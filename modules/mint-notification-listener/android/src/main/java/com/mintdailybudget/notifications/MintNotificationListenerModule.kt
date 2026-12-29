package com.mintdailybudget.notifications

import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import androidx.core.os.bundleOf
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

class MintNotificationListenerModule : Module() {
  companion object {
    private var activeModule: WeakReference<MintNotificationListenerModule>? = null

    fun notifyCaptured(
      id: String,
      packageName: String,
      title: String,
      text: String,
      postedAt: Long
    ) {
      activeModule?.get()?.sendEvent(
        "onNotificationCaptured",
        bundleOf(
          "id" to id,
          "packageName" to packageName,
          "title" to title,
          "text" to text,
          "postedAt" to postedAt.toDouble()
        )
      )
    }
  }

  override fun definition() = ModuleDefinition {
    Name("MintNotificationListener")

    Events("onNotificationCaptured")

    OnStartObserving("onNotificationCaptured") {
      activeModule = WeakReference(this@MintNotificationListenerModule)
    }

    OnStopObserving("onNotificationCaptured") {
      activeModule = null
    }

    Function("isPermissionGranted") {
      val context = appContext.reactContext ?: return@Function false
      val flat = Settings.Secure.getString(
        context.contentResolver,
        "enabled_notification_listeners"
      ) ?: return@Function false
      val expected = ComponentName(
        context,
        MintNotificationListenerService::class.java
      ).flattenToString()
      flat.split(":").any { entry ->
        entry.equals(expected, ignoreCase = true) ||
          entry.contains(context.packageName, ignoreCase = true)
      }
    }

    Function("openPermissionSettings") {
      val context = appContext.reactContext ?: return@Function false
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
      true
    }

    Function("setEnabledPackages") { packages: List<String> ->
      val context = appContext.reactContext ?: return@Function false
      MintNotificationStore.setEnabledPackages(context, packages)
      true
    }

    Function("drainCapturedNotificationsJson") {
      val context = appContext.reactContext ?: return@Function "[]"
      MintNotificationStore.drain(context)
    }

    Function("getPendingQueueCount") {
      val context = appContext.reactContext ?: return@Function 0
      MintNotificationStore.count(context)
    }
  }
}
