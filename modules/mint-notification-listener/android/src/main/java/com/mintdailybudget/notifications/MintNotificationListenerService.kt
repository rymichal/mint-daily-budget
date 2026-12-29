package com.mintdailybudget.notifications

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class MintNotificationListenerService : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val pkg = sbn.packageName ?: return
    val allowed = MintNotificationStore.getEnabledPackages(applicationContext)
    if (!allowed.contains(pkg)) return

    val notification = sbn.notification ?: return
    // Ignore ongoing/group summary banners
    if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
    if ((notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) return

    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val shortText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val body = if (bigText.isNotEmpty()) bigText else shortText

    if (title.isEmpty() && body.isEmpty()) return

    val postedAt = sbn.postTime
    val timeBucket = postedAt / 10_000L
    val dedupId = "$pkg|$timeBucket|$title|$body"

    val added = MintNotificationStore.enqueue(
      context = applicationContext,
      id = dedupId,
      packageName = pkg,
      title = title,
      text = body,
      postedAt = postedAt
    )

    if (added) {
      MintNotificationListenerModule.notifyCaptured(
        id = dedupId,
        packageName = pkg,
        title = title,
        text = body,
        postedAt = postedAt
      )
    }
  }
}
