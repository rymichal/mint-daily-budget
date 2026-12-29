package com.mintdailybudget.notifications

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

object MintNotificationStore {
  private const val PREFS_NAME = "mint_notification_capture_prefs"
  private const val KEY_QUEUE = "captured_queue_json"
  private const val KEY_PACKAGES = "enabled_packages"
  private const val MAX_QUEUE_SIZE = 200

  val DEFAULT_PACKAGES = setOf(
    "com.venmo",
    "com.americanexpress.android.acctsvcs.us"
  )

  private val lock = Any()

  fun getEnabledPackages(context: Context): Set<String> {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    return prefs.getStringSet(KEY_PACKAGES, DEFAULT_PACKAGES) ?: DEFAULT_PACKAGES
  }

  fun setEnabledPackages(context: Context, packages: List<String>) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().putStringSet(KEY_PACKAGES, packages.toSet()).apply()
  }

  fun enqueue(
    context: Context,
    id: String,
    packageName: String,
    title: String,
    text: String,
    postedAt: Long
  ): Boolean {
    synchronized(lock) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val raw = prefs.getString(KEY_QUEUE, "[]") ?: "[]"
      val arr = try {
        JSONArray(raw)
      } catch (_: Exception) {
        JSONArray()
      }

      // Prevent duplicate capture when Android re-posts/updates the same notification within seconds
      for (i in 0 until arr.length()) {
        val existing = arr.optJSONObject(i) ?: continue
        if (existing.optString("id") == id) {
          return false
        }
      }

      val item = JSONObject().apply {
        put("id", id)
        put("packageName", packageName)
        put("title", title)
        put("text", text)
        put("postedAt", postedAt)
      }
      arr.put(item)

      val trimmed = JSONArray()
      val start = maxOf(0, arr.length() - MAX_QUEUE_SIZE)
      for (i in start until arr.length()) {
        trimmed.put(arr.get(i))
      }

      prefs.edit().putString(KEY_QUEUE, trimmed.toString()).apply()
      return true
    }
  }

  fun drain(context: Context): String {
    synchronized(lock) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val raw = prefs.getString(KEY_QUEUE, "[]") ?: "[]"
      prefs.edit().putString(KEY_QUEUE, "[]").apply()
      return raw
    }
  }

  fun count(context: Context): Int {
    synchronized(lock) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val raw = prefs.getString(KEY_QUEUE, "[]") ?: "[]"
      return try {
        JSONArray(raw).length()
      } catch (_: Exception) {
        0
      }
    }
  }
}
