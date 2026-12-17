package expo.modules.paperworknative

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.security.SecureRandom
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Scanly backup file: a zip that streams, so a large library never has to fit in memory.
 *
 *   backup.json          plain header: format, version, and the key-derivation salt when protected
 *   data.json[.enc]      documents, pages, dates and settings (written by the JS side)
 *   pages/<name>[.enc]   every page and thumbnail, decrypted from this phone's vault
 *
 * The vault key lives in this phone's Keystore and cannot leave it, so pages are written out in the
 * clear or, with a password, each sealed with AES-256-GCM under a PBKDF2-SHA256 key (random IV per
 * entry). A wrong password fails on data.json before anything is changed.
 */
object Backup {
  const val FORMAT = "scanly-backup"
  const val VERSION = 1
  private const val ITERATIONS = 210_000
  private const val HEADER = "backup.json"
  private const val DATA = "data.json"
  private const val PAGES = "pages/"
  private const val MAX_ENTRY = 64L * 1024 * 1024

  class NeedsPassword : Exception("This backup is protected with a password.")
  class WrongPassword : Exception("That password is not right for this backup.")
  class Invalid(message: String) : Exception(message)

  private class Sealer(private val key: SecretKeySpec?) {
    private val random = SecureRandom()
    val suffix = if (key == null) "" else ".enc"
    fun seal(plain: ByteArray): ByteArray {
      if (key == null) return plain
      val iv = ByteArray(12).also(random::nextBytes)
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
      return iv + cipher.doFinal(plain)
    }
    fun open(sealed: ByteArray): ByteArray {
      if (key == null) return sealed
      if (sealed.size < 12 + 16) throw Invalid("This backup file is damaged.")
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, sealed, 0, 12))
      return cipher.doFinal(sealed, 12, sealed.size - 12)
    }
  }

  private fun deriveKey(password: String, salt: ByteArray, iterations: Int): SecretKeySpec {
    val spec = PBEKeySpec(password.toCharArray(), salt, iterations, 256)
    val bytes = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
    spec.clearPassword()
    return SecretKeySpec(bytes, "AES")
  }

  /** Writes the backup. `pageNames` are vault-relative names; missing pages are skipped and counted. */
  fun write(context: Context, uri: Uri, dataJson: String, pageNames: List<String>, password: String?): Pair<Int, Int> {
    val header = JSONObject().put("format", FORMAT).put("version", VERSION).put("createdAt", System.currentTimeMillis())
    val sealer = if (password.isNullOrEmpty()) {
      header.put("encrypted", false)
      Sealer(null)
    } else {
      val salt = ByteArray(16).also(SecureRandom()::nextBytes)
      header.put("encrypted", true).put("kdf", "PBKDF2WithHmacSHA256").put("iterations", ITERATIONS)
        .put("salt", Base64.encodeToString(salt, Base64.NO_WRAP))
      Sealer(deriveKey(password, salt, ITERATIONS))
    }
    val resolver = context.contentResolver
    val stream = runCatching { resolver.openOutputStream(uri, "wt") }.getOrNull() ?: resolver.openOutputStream(uri, "w")
      ?: throw IllegalStateException("Could not write to that place.")
    var written = 0
    var missing = 0
    try {
      ZipOutputStream(BufferedOutputStream(stream, 256 * 1024)).use { zip ->
        fun put(name: String, bytes: ByteArray, compress: Boolean) {
          val entry = ZipEntry(name)
          if (!compress) zip.setLevel(0) else zip.setLevel(6)
          zip.putNextEntry(entry)
          zip.write(bytes)
          zip.closeEntry()
        }
        put(HEADER, header.toString().toByteArray(Charsets.UTF_8), true)
        put(DATA + sealer.suffix, sealer.seal(dataJson.toByteArray(Charsets.UTF_8)), true)
        for (name in pageNames.distinct()) {
          val plain = try {
            Vault.decrypt(context, name)
          } catch (e: Exception) {
            missing++
            continue
          }
          // JPEGs are already compressed; storing them saves time.
          put(PAGES + name + sealer.suffix, sealer.seal(plain), false)
          written++
        }
      }
    } catch (e: Exception) {
      // Half a backup looks like a good one in the file list: remove it.
      runCatching { DocumentsContract.deleteDocument(resolver, uri) }
      throw e
    }
    return written to missing
  }

  private fun readEntry(zip: ZipInputStream): ByteArray {
    val out = ByteArrayOutputStream()
    val buffer = ByteArray(64 * 1024)
    while (true) {
      val n = zip.read(buffer)
      if (n < 0) break
      out.write(buffer, 0, n)
      if (out.size() > MAX_ENTRY) throw Invalid("This backup file is damaged.")
    }
    return out.toByteArray()
  }

  private fun open(context: Context, uri: Uri): InputStream =
    context.contentResolver.openInputStream(uri) ?: throw Invalid("Could not open that file.")

  /** Reads the header and data entry (always the first two). Returns the data JSON and the sealer for pages. */
  private fun readStart(zip: ZipInputStream, password: String?): Pair<String, Sealer> {
    val first = try { zip.nextEntry } catch (e: Exception) { null }
    if (first == null || first.name != HEADER) throw Invalid("This is not a Scanly backup file.")
    val header = try { JSONObject(String(readEntry(zip), Charsets.UTF_8)) } catch (e: Exception) { throw Invalid("This is not a Scanly backup file.") }
    if (header.optString("format") != FORMAT) throw Invalid("This is not a Scanly backup file.")
    if (header.optInt("version", 0) > VERSION) throw Invalid("This backup was made by a newer Scanly. Update the app, then try again.")
    val encrypted = header.optBoolean("encrypted", false)
    if (encrypted && password.isNullOrEmpty()) throw NeedsPassword()
    val sealer = if (encrypted) {
      val salt = Base64.decode(header.optString("salt"), Base64.NO_WRAP)
      // A made-up iteration count could freeze the phone for hours.
      val iterations = header.optInt("iterations", ITERATIONS)
      if (iterations !in 1..5_000_000) throw Invalid("This backup file is damaged.")
      Sealer(deriveKey(password!!, salt, iterations))
    } else Sealer(null)
    val second = zip.nextEntry ?: throw Invalid("This backup file is damaged.")
    if (second.name != DATA + sealer.suffix) throw Invalid("This backup file is damaged.")
    val data = try {
      sealer.open(readEntry(zip))
    } catch (e: AEADBadTagException) {
      throw WrongPassword()
    }
    return String(data, Charsets.UTF_8) to sealer
  }

  /** Checks the file and password and returns the data JSON, without touching this phone's data. */
  fun inspect(context: Context, uri: Uri, password: String?): String =
    ZipInputStream(BufferedInputStream(open(context, uri), 256 * 1024)).use { zip -> readStart(zip, password).first }

  /**
   * Stores the pages of the given documents into this phone's vault, re-encrypted with its own key.
   * Returns how many page files were restored.
   */
  fun restorePages(context: Context, uri: Uri, password: String?, docIds: Set<String>): Int {
    var restored = 0
    ZipInputStream(BufferedInputStream(open(context, uri), 256 * 1024)).use { zip ->
      val sealer = readStart(zip, password).second
      while (true) {
        val entry = zip.nextEntry ?: break
        if (entry.isDirectory || !entry.name.startsWith(PAGES) || !entry.name.endsWith(sealer.suffix)) continue
        val name = entry.name.removePrefix(PAGES).removeSuffix(sealer.suffix)
        if (name.substringBefore('/') !in docIds) continue
        val plain = try {
          sealer.open(readEntry(zip))
        } catch (e: AEADBadTagException) {
          throw Invalid("This backup file is damaged.")
        }
        Vault.encrypt(context, plain, name)
        restored++
      }
    }
    return restored
  }
}
