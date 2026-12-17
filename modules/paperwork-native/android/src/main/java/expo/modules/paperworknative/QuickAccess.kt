package expo.modules.paperworknative

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.widget.RemoteViews
import org.json.JSONArray

/** Deep links into the app's capture screen (handled by Expo Router). */
internal object Links {
  fun intent(context: Context, path: String): Intent =
    Intent(Intent.ACTION_VIEW, Uri.parse("paperwork://$path")).setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
}

/** Quick Settings tile: opens the document scanner straight away. */
class ScanTileService : TileService() {
  override fun onStartListening() {
    val tile = qsTile ?: return
    tile.label = "Scan document"
    tile.state = Tile.STATE_INACTIVE
    if (Build.VERSION.SDK_INT >= 29) tile.subtitle = "Scanly"
    tile.updateTile()
  }

  override fun onClick() {
    val intent = Links.intent(this, "capture?mode=scan")
    if (Build.VERSION.SDK_INT >= 34) {
      startActivityAndCollapse(PendingIntent.getActivity(this, 21, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    } else {
      @Suppress("DEPRECATION")
      startActivityAndCollapse(intent)
    }
  }
}

/**
 * "Coming up" home-screen widget. The app writes a small snapshot (title, kind, date) whenever its
 * dates change; while the app lock is on, only counts are shown so nothing private is on the home screen.
 */
class ComingUpWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val views = render(context)
    ids.forEach { manager.updateAppWidget(it, views) }
  }

  companion object {
    private const val PREFS = "scanly_widget"

    fun save(context: Context, json: String, locked: Boolean) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("items", json).putBoolean("locked", locked).apply()
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, ComingUpWidget::class.java))
      if (ids.isNotEmpty()) {
        val views = render(context)
        ids.forEach { manager.updateAppWidget(it, views) }
      }
    }

    private fun render(context: Context): RemoteViews {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val locked = prefs.getBoolean("locked", false)
      val items = runCatching { JSONArray(prefs.getString("items", "[]")) }.getOrDefault(JSONArray())
      val now = System.currentTimeMillis()
      val lines = mutableListOf<String>()
      for (i in 0 until items.length()) {
        val o = items.optJSONObject(i) ?: continue
        val at = o.optLong("at")
        // Rounded, so a 23- or 25-hour day (clock change) still counts as one.
        val days = Math.round((at - startOfToday(now)) / 86_400_000.0).toInt()
        if (days < -7) continue
        val whenText = when {
          days < 0 -> "${-days}d overdue"
          days == 0 -> "today"
          days == 1 -> "tomorrow"
          else -> "in ${days}d"
        }
        val title = if (locked) "A document" else o.optString("title")
        lines.add("$title · ${o.optString("kind")} $whenText")
        if (lines.size == 3) break
      }
      val v = RemoteViews(context.packageName, R.layout.scanly_widget)
      val ids = intArrayOf(R.id.widget_line1, R.id.widget_line2, R.id.widget_line3)
      if (lines.isEmpty()) lines.add("Nothing coming up. Tap to scan.")
      ids.forEachIndexed { i, id -> v.setTextViewText(id, lines.getOrElse(i) { "" }) }
      v.setOnClickPendingIntent(
        R.id.widget_root,
        PendingIntent.getActivity(context, 22, Links.intent(context, "upcoming"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      )
      return v
    }

    private fun startOfToday(now: Long): Long = java.util.Calendar.getInstance().apply {
      timeInMillis = now
      set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0); set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0)
    }.timeInMillis
  }
}
