package expo.modules.paperworknative

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Color
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import android.net.Uri
import android.os.PersistableBundle
import android.view.WindowManager
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import java.io.File
import java.io.FileOutputStream

class PaperworkError(message: String, cause: Throwable? = null) : CodedException("ERR_PAPERWORK", message, cause)

class PaperworkNativeModule : Module() {
  private var pendingScan: Promise? = null
  private var pendingPick: Promise? = null

  private fun pick(intent: android.content.Intent, promise: Promise) {
    val activity = appContext.currentActivity ?: return promise.reject(PaperworkError("The app is not in the foreground."))
    pendingPick?.resolve(null)
    pendingPick = promise
    try {
      activity.startActivityForResult(intent, PICK_REQUEST)
    } catch (e: Exception) {
      pendingPick = null
      promise.reject(PaperworkError("No file app on this phone can open a backup.", e))
    }
  }

  private fun <T> backupCall(block: () -> T): T = try {
    block()
  } catch (e: Backup.NeedsPassword) {
    throw CodedException("ERR_NEEDS_PASSWORD", e.message, null)
  } catch (e: Backup.WrongPassword) {
    throw CodedException("ERR_WRONG_PASSWORD", e.message, null)
  } catch (e: Backup.Invalid) {
    throw PaperworkError(e.message ?: "This is not a Scanly backup file.")
  }

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

  private fun prefs() = context.getSharedPreferences("paperwork_native", Context.MODE_PRIVATE)

  private fun sanitize(name: String) = name.replace(Regex("[^A-Za-z0-9 ._-]"), "").trim().ifEmpty { "Document" }.take(80)

  override fun definition() = ModuleDefinition {
    Name("PaperworkNative")

    /** Opens Google's document scanner (edge detection, crop, cleanup). Resolves with page image URIs; empty if cancelled. */
    AsyncFunction("scan") { pageLimit: Int, promise: Promise ->
      val activity: Activity = appContext.currentActivity ?: return@AsyncFunction promise.reject(PaperworkError("The app is not in the foreground."))
      if (pendingScan != null) return@AsyncFunction promise.reject(PaperworkError("A scan is already open."))
      val options = GmsDocumentScannerOptions.Builder()
        .setGalleryImportAllowed(true)
        .setPageLimit(pageLimit.coerceIn(1, 30))
        .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
        .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
        .build()
      pendingScan = promise
      GmsDocumentScanning.getClient(options).getStartScanIntent(activity)
        .addOnSuccessListener { sender ->
          try {
            activity.startIntentSenderForResult(sender, SCAN_REQUEST, null, 0, 0, 0)
          } catch (e: Exception) {
            pendingScan = null
            promise.reject(PaperworkError("Could not open the scanner.", e))
          }
        }
        .addOnFailureListener { e ->
          pendingScan = null
          promise.reject(PaperworkError("The scanner is not available on this phone. Import images instead.", e))
        }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode == PICK_REQUEST) {
        val promise = pendingPick ?: return@OnActivityResult
        pendingPick = null
        val uri = payload.data?.data
        promise.resolve(if (payload.resultCode == Activity.RESULT_OK && uri != null) uri.toString() else null)
        return@OnActivityResult
      }
      if (payload.requestCode != SCAN_REQUEST) return@OnActivityResult
      val pages = if (payload.resultCode == Activity.RESULT_OK)
        GmsDocumentScanningResult.fromActivityResultIntent(payload.data)?.pages?.map { it.imageUri.toString() } ?: emptyList()
      else emptyList()
      val promise = pendingScan
      pendingScan = null
      if (promise != null) {
        promise.resolve(pages)
      } else if (pages.isNotEmpty()) {
        // The app was killed while the camera was open: keep the result for the next launch.
        prefs().edit().putString("pendingScan", JSONArray(pages).toString()).apply()
      }
    }

    /** Android's "Save to" screen. Resolves to a content URI, or null when cancelled. */
    AsyncFunction("pickBackupDestination") { name: String, promise: Promise ->
      pick(
        android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT).addCategory(android.content.Intent.CATEGORY_OPENABLE)
          .setType("application/zip").putExtra(android.content.Intent.EXTRA_TITLE, name),
        promise
      )
    }

    /** Android's file picker for a backup. Resolves to a content URI, or null when cancelled. */
    AsyncFunction("pickBackupFile") { promise: Promise ->
      pick(
        android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT).addCategory(android.content.Intent.CATEGORY_OPENABLE).setType("*/*")
          .putExtra(android.content.Intent.EXTRA_MIME_TYPES, arrayOf("application/zip", "application/octet-stream", "application/x-zip-compressed")),
        promise
      )
    }

    AsyncFunction("exportBackup") { uri: String, dataJson: String, pageNames: List<String>, password: String? ->
      val (pages, missing) = backupCall { Backup.write(context, Uri.parse(uri), dataJson, pageNames, password) }
      mapOf("pages" to pages, "missing" to missing)
    }

    /** Rejects with ERR_NEEDS_PASSWORD or ERR_WRONG_PASSWORD for protected backups. */
    AsyncFunction("inspectBackup") { uri: String, password: String? ->
      backupCall { Backup.inspect(context, Uri.parse(uri), password) }
    }

    AsyncFunction("restoreBackupPages") { uri: String, password: String?, docIds: List<String> ->
      backupCall { Backup.restorePages(context, Uri.parse(uri), password, docIds.toSet()) }
    }

    Function("hasPendingScan") { prefs().contains("pendingScan") }

    /** Pages from a scan that finished after Android restarted the app. Returned once. */
    Function("takePendingScan") {
      val json = prefs().getString("pendingScan", null) ?: return@Function emptyList<String>()
      prefs().edit().remove("pendingScan").apply()
      val array = try { JSONArray(json) } catch (e: Exception) { JSONArray() }
      (0 until array.length()).map { array.optString(it) }.filter { uri ->
        val path = Uri.parse(uri).path
        path == null || File(path).exists()
      }
    }

    /**
     * One page end to end: decode at a bounded size (upright), read its text, store an encrypted
     * page and thumbnail, then delete the plaintext source if it is in our cache.
     */
    AsyncFunction("importPage") { sourceUri: String, baseName: String ->
      val bitmap = try {
        Pages.decode(context, sourceUri, Pages.PAGE_MAX_SIDE)
      } catch (e: OutOfMemoryError) {
        throw PaperworkError("This image is too large to process.")
      }
      try {
        val text = try {
          Tasks.await(recognizer.process(InputImage.fromBitmap(bitmap, 0))).text
        } catch (e: Exception) {
          ""
        }
        val page = Vault.encrypt(context, Pages.jpeg(bitmap, 85), "$baseName.jpg")
        val thumb = Pages.scaleDown(bitmap.copy(bitmap.config ?: android.graphics.Bitmap.Config.ARGB_8888, false), Pages.THUMB_MAX_SIDE)
        Vault.encrypt(context, Pages.jpeg(thumb, 75), "$baseName.thumb.jpg")
        thumb.recycle()
        Pages.deleteIfOurCache(context, sourceUri)
        mapOf("name" to "$baseName.jpg", "thumb" to "$baseName.thumb.jpg", "text" to text, "bytes" to page.length().toDouble())
      } finally {
        bitmap.recycle()
      }
    }

    /** Remove a plaintext source without importing it (cancelled review, recovered scan discarded). */
    Function("discardSource") { uri: String -> Pages.deleteIfOurCache(context, uri) }

    /** Decrypt a page to a short-lived cache file for display. Written atomically under a unique name. */
    AsyncFunction("openPage") { relativeName: String ->
      val target = File(Vault.plainDir(context), relativeName.replace('/', '_'))
      if (!target.exists()) {
        val temp = File.createTempFile("page", ".tmp", Vault.plainDir(context))
        temp.writeBytes(Vault.decrypt(context, relativeName))
        if (!temp.renameTo(target)) temp.delete()
      }
      Uri.fromFile(target).toString()
    }

    Function("clearPlainCache") { Vault.clearPlain(context) }

    /** Skipped while a recovered scan is waiting: its pages live in the scanner's cache folder. */
    Function("sweepCaches") {
      if (prefs().contains("pendingScan")) Vault.clearPlain(context) else Vault.sweepCaches(context)
    }

    AsyncFunction("sweepOrphans") { keepDocIds: List<String> -> Vault.sweepOrphans(context, keepDocIds.toSet()) }

    AsyncFunction("deleteDocumentFiles") { docId: String ->
      if (docId.matches(Regex("^[A-Za-z0-9-]+$"))) File(Vault.root(context), docId).deleteRecursively()
    }

    AsyncFunction("wipeVault") { Vault.wipe(context) }

    /** Copy one decrypted page out for sharing. */
    AsyncFunction("exportPage") { relativeName: String, fileName: String ->
      val out = File(Vault.exportDir(context), "${sanitize(fileName)}.jpg")
      out.writeBytes(Vault.decrypt(context, relativeName))
      Uri.fromFile(out).toString()
    }

    /** One page per image on an A4 canvas: about 150 dpi, or 105 for long documents, because a PDF is held in memory until it is written. */
    AsyncFunction("exportPdf") { relativeNames: List<String>, fileName: String ->
      if (relativeNames.isEmpty()) throw PaperworkError("This document has no pages.")
      val maxSide = if (relativeNames.size <= 10) 1754 else 1240
      val pdf = PdfDocument()
      try {
        relativeNames.forEachIndexed { index, name ->
          val plain = Vault.decrypt(context, name)
          val decoded = android.graphics.BitmapFactory.decodeByteArray(plain, 0, plain.size) ?: throw PaperworkError("A page could not be read.")
          val bitmap = Pages.scaleDown(decoded, maxSide)
          val landscape = bitmap.width > bitmap.height
          val pageW = if (landscape) 842 else 595
          val pageH = if (landscape) 595 else 842
          val page = pdf.startPage(PdfDocument.PageInfo.Builder(pageW, pageH, index + 1).create())
          val scale = minOf(pageW.toFloat() / bitmap.width, pageH.toFloat() / bitmap.height)
          val w = (bitmap.width * scale).toInt()
          val h = (bitmap.height * scale).toInt()
          val left = (pageW - w) / 2
          val top = (pageH - h) / 2
          page.canvas.drawColor(Color.WHITE)
          page.canvas.drawBitmap(bitmap, null, Rect(left, top, left + w, top + h), null)
          pdf.finishPage(page)
          bitmap.recycle()
        }
        val out = File(Vault.exportDir(context), "${sanitize(fileName)}.pdf")
        FileOutputStream(out).use { pdf.writeTo(it) }
        Uri.fromFile(out).toString()
      } finally {
        pdf.close()
      }
    }

    /** Keep documents out of screenshots and the recent-apps thumbnail. */
    Function("setSecure") { secure: Boolean ->
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread {
        if (secure) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
      }
    }

    Function("copySensitive") { text: String ->
      val clip = ClipData.newPlainText("Document text", text)
      clip.description.extras = PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
      context.getSystemService(ClipboardManager::class.java).setPrimaryClip(clip)
    }

    /** Snapshot for the "Coming up" widget: [{title, kind, at}], soonest first. */
    Function("setWidgetData") { json: String, locked: Boolean ->
      ComingUpWidget.save(context, json, locked)
    }

    /** Long-press shortcuts on the launcher icon: Scan and Import. */
    Function("installShortcuts") {
      if (android.os.Build.VERSION.SDK_INT < 25) return@Function false
      val manager = context.getSystemService(android.content.pm.ShortcutManager::class.java) ?: return@Function false
      fun shortcut(id: String, mode: String, label: String, icon: Int) =
        android.content.pm.ShortcutInfo.Builder(context, id)
          .setShortLabel(label)
          .setIcon(android.graphics.drawable.Icon.createWithResource(context, icon))
          .setIntent(Links.intent(context, "capture?mode=$mode"))
          .build()
      runCatching {
        manager.dynamicShortcuts = listOf(
          shortcut("scan", "scan", "Scan", R.drawable.ic_scanly_shortcut_scan),
          shortcut("import", "import", "Import", R.drawable.ic_scanly_shortcut_import),
        )
        true
      }.getOrDefault(false)
    }

    OnDestroy {
      runCatching { recognizer.close() }
    }
  }

  companion object {
    private const val SCAN_REQUEST = 6401
    private const val PICK_REQUEST = 6402
  }
}
