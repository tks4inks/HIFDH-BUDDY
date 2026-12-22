package com.safharecall.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log
import java.time.LocalDate

/** Runs only while the phone is locked: rings, and brings the lock screen back when a blocked app opens. */
class LockService : Service() {
    private val main = Handler(Looper.getMainLooper())
    private lateinit var store: Store
    private var open = emptySet<String>()
    private var openedFor: Plan? = null
    private var front: String? = null
    private var seen = 0L
    private var player: MediaPlayer? = null
    private val tick = object : Runnable {
        override fun run() {
            if (!store.locked()) return finish()
            enforce()
            main.postDelayed(this, if (getSystemService(PowerManager::class.java).isInteractive) 600 else 3000)
        }
    }

    override fun onBind(i: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        store = Store(this)
        running = this
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("lock", "Daily lock", NotificationManager.IMPORTANCE_LOW))
        val tap = PendingIntent.getActivity(this, 1, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val note = Notification.Builder(this, "lock").setSmallIcon(R.drawable.ic_note).setOngoing(true)
            .setContentTitle("Your phone is locked for revision")
            .setContentText("It opens when today's practice is done.").setContentIntent(tap).build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(1, note)
    }

    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        main.removeCallbacks(tick)
        if (!store.locked()) { finish(); return START_NOT_STICKY }
        seen = System.currentTimeMillis()
        front = null
        if (i?.getBooleanExtra("ring", false) == true && !inCall()) ring()
        if (!inCall() && !MainActivity.visible) showLock()
        main.post(tick)
        return START_STICKY
    }

    private fun enforce() {
        val plan = store.commitment.on(LocalDate.now())
        if (plan != openedFor) {
            openedFor = plan
            open = Apps.open(this, plan)
            if (Owner.active(this)) Owner.lock(this, open)
        }
        // A call is never interrupted, whichever app carries it.
        if (inCall()) return
        val pkg = latest() ?: return
        if (pkg !in open) { Log.i("SafhaLock", "covering $pkg"); showLock() }
    }

    /** The app that came to the front last. */
    private fun latest(): String? {
        val now = System.currentTimeMillis()
        val events = getSystemService(UsageStatsManager::class.java).queryEvents(seen - 2000, now) ?: return front
        val e = UsageEvents.Event()
        while (events.hasNextEvent()) {
            events.getNextEvent(e)
            if (e.eventType == UsageEvents.Event.ACTIVITY_RESUMED) front = e.packageName
        }
        seen = now
        return front
    }

    private fun inCall() = getSystemService(AudioManager::class.java).mode in
        setOf(AudioManager.MODE_RINGTONE, AudioManager.MODE_IN_CALL, AudioManager.MODE_IN_COMMUNICATION)

    private fun showLock() = startActivity(Intent(this, LockActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

    private fun ring() {
        quiet()
        val sound = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
        val use = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        player = runCatching {
            MediaPlayer().apply { setAudioAttributes(use); setDataSource(this@LockService, sound); isLooping = true; prepare(); start() }
        }.onFailure { Log.w("SafhaLock", "no alarm sound", it) }.getOrNull()
        @Suppress("DEPRECATION")
        getSystemService(Vibrator::class.java)?.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 600, 900), 0), use)
        main.postDelayed(::quiet, 3 * 60_000L)
    }

    private fun quiet() {
        player?.release()
        player = null
        getSystemService(Vibrator::class.java)?.cancel()
    }

    private fun finish() {
        quiet()
        if (Owner.active(this)) Owner.release(this)
        LockActivity.close()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        quiet()
        main.removeCallbacksAndMessages(null)
        running = null
        super.onDestroy()
    }

    companion object {
        private var running: LockService? = null
        fun quiet() { running?.quiet() }

        /** Starts the lock if it is due. If it is over, clears anything it left behind. */
        fun sync(c: Context, ring: Boolean = false) {
            if (Store(c).locked()) runCatching {
                c.startForegroundService(Intent(c, LockService::class.java).putExtra("ring", ring))
            }.onFailure { Log.w("SafhaLock", "could not start", it) }
            else running?.finish() ?: run { if (Owner.active(c)) Owner.release(c) }
        }
    }
}
