package com.safharecall.app

import android.app.Activity
import android.app.ActivityManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import java.time.LocalDate
import java.time.LocalDateTime

/** The screen that stands in front of blocked apps. */
class LockActivity : Activity() {
    private lateinit var progress: TextView
    private lateinit var bar: ProgressBar
    private lateinit var extra: LinearLayout
    private val main = Handler(Looper.getMainLooper())
    private val tick = object : Runnable { override fun run() { draw(); main.postDelayed(this, 1000) } }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        current = this
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(28), dp(40), dp(28), dp(32))
        }
        col.addView(text("Time for your two pages", 32f).apply { typeface = Typeface.SERIF; isAccessibilityHeading(this) })
        progress = text("", 19f)
        col.addView(progress, gap(12))
        bar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            progressTintList = android.content.res.ColorStateList.valueOf(PAGE)
            progressBackgroundTintList = android.content.res.ColorStateList.valueOf(PAGE)
        }
        col.addView(bar, gap(16))
        col.addView(button("Start revising", true) {
            LockService.quiet()
            startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }, gap(28))
        col.addView(button("Stop the sound") { LockService.quiet() }, gap(12))
        col.addView(text("These stay open", 16f), gap(36))
        col.addView(row(button("Call") { go(Apps.callIntent()) }, button("Messages") { go(Apps.messageIntent(this)) }), gap(8))
        extra = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        col.addView(extra, gap(0))
        setContentView(ScrollView(this).apply {
            isFillViewport = true
            setBackgroundColor(DEEP)
            fitsSystemWindows = true
            addView(col)
        })
    }

    override fun onResume() {
        super.onResume()
        if (!Store(this).locked()) return finish()
        if (Owner.active(this) && getSystemService(ActivityManager::class.java).lockTaskModeState == ActivityManager.LOCK_TASK_MODE_NONE) {
            Owner.lock(this, Apps.open(this, plan()))
            startLockTask()
        }
        extra.removeAllViews()
        plan().allowed.forEach { pkg ->
            val launch = packageManager.getLaunchIntentForPackage(pkg) ?: return@forEach
            val name = packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0))
            extra.addView(button(name.toString()) { go(launch) }, gap(8))
        }
        tick.run()
    }

    override fun onPause() { main.removeCallbacks(tick); super.onPause() }
    override fun onDestroy() { if (current === this) current = null; super.onDestroy() }

    @Deprecated("Back must not leave the lock screen")
    override fun onBackPressed() = Unit

    private fun plan() = Store(this).commitment.on(LocalDate.now())

    private fun draw() {
        val store = Store(this)
        if (!store.locked(LocalDateTime.now())) return close()
        val p = store.practice
        val done = if (p.date == LocalDate.now().toString()) p.seconds else 0
        progress.text = "${done / 60} of ${(p.goalSeconds + 59) / 60} minutes done today. Your phone opens when you reach your goal, or at midnight."
        bar.max = p.goalSeconds
        bar.progress = done
    }

    private fun go(i: Intent) { runCatching { startActivity(i) } }
    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()
    private fun gap(top: Int) = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(top) }
    private fun text(s: String, size: Float) = TextView(this).apply { text = s; textSize = size; setTextColor(Color.WHITE) }
    private fun isAccessibilityHeading(v: TextView) { if (android.os.Build.VERSION.SDK_INT >= 28) v.isAccessibilityHeading = true }
    private fun row(vararg v: Button) = LinearLayout(this).apply {
        v.forEachIndexed { i, b -> addView(b, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { if (i > 0) marginStart = dp(8) }) }
    }

    private fun button(label: String, solid: Boolean = false, tap: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        textSize = 18f
        minHeight = dp(52)
        stateListAnimator = null
        setTextColor(if (solid) DEEP else Color.WHITE)
        background = GradientDrawable().apply {
            cornerRadius = dp(8).toFloat()
            if (solid) setColor(PAGE) else setStroke(dp(1), PAGE)
        }
        setOnClickListener { tap() }
    }

    companion object {
        private val DEEP = Color.parseColor("#0b4a66")
        private val PAGE = Color.parseColor("#def3fc")
        private var current: LockActivity? = null

        fun close() {
            val a = current ?: return
            val am = a.getSystemService(ActivityManager::class.java)
            if (am.lockTaskModeState == ActivityManager.LOCK_TASK_MODE_LOCKED) runCatching { a.stopLockTask() }
            a.finishAndRemoveTask()
        }
    }
}
