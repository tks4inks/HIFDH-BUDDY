package com.safharecall.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

object Alarms {
    fun canBeExact(c: Context) =
        Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

    /** Sets the next daily alarm, plus one just after midnight that ends a lock left over from the day before. */
    fun schedule(c: Context) {
        val am = c.getSystemService(AlarmManager::class.java)
        val ring = pending(c, "ring")
        val midnight = pending(c, "midnight")
        am.cancel(ring)
        am.cancel(midnight)
        val at = Store(c).commitment.nextAlarm(LocalDateTime.now()) ?: return
        val show = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val newDay = millis(LocalDate.now().plusDays(1).atStartOfDay().plusSeconds(1))
        if (canBeExact(c)) {
            am.setAlarmClock(AlarmManager.AlarmClockInfo(millis(at), show), ring)
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, newDay, midnight)
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, millis(at), ring)
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, newDay, midnight)
        }
    }

    private fun millis(t: LocalDateTime) = t.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
    private fun pending(c: Context, action: String) = PendingIntent.getBroadcast(
        c, 0, Intent(c, AlarmReceiver::class.java).setAction(action), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        LockService.sync(c, ring = i.action == "ring")
        Alarms.schedule(c)
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        Alarms.schedule(c)
        LockService.sync(c)
    }
}
