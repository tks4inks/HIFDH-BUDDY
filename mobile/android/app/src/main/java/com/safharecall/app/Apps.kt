package com.safharecall.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.AlarmClock
import android.provider.Settings
import android.provider.Telephony
import android.telecom.TelecomManager
import android.view.inputmethod.InputMethodManager

/** Which apps stay usable during the lock. */
object Apps {
    /** Calls, emergency screens and system pieces that must never be covered, on any brand of phone. */
    private val ALWAYS = setOf(
        "android", "com.android.systemui", "com.android.phone", "com.android.server.telecom", "com.android.incallui",
        "com.android.dialer", "com.google.android.dialer", "com.samsung.android.dialer", "com.samsung.android.incallui",
        "com.android.emergency", "com.google.android.apps.safetyhub", "com.sec.android.app.safetyassurance",
        "com.android.cellbroadcastreceiver", "com.google.android.cellbroadcastreceiver",
        "com.android.permissioncontroller", "com.google.android.permissioncontroller",
    )

    fun dialer(c: Context): String? = c.getSystemService(TelecomManager::class.java)?.defaultDialerPackage
    fun messages(c: Context): String? = Telephony.Sms.getDefaultSmsPackage(c)
    private fun clock(c: Context) = resolve(c, Intent(AlarmClock.ACTION_SHOW_ALARMS))
    private fun settings(c: Context) = resolve(c, Intent(Settings.ACTION_SETTINGS)) ?: "com.android.settings"
    private fun resolve(c: Context, i: Intent) = i.resolveActivity(c.packageManager)?.packageName

    /** Always open: calls, messages, the clock and the keyboard. */
    fun essential(c: Context): Set<String> =
        ALWAYS + listOfNotNull(c.packageName, dialer(c), messages(c), clock(c)) +
            c.getSystemService(InputMethodManager::class.java).enabledInputMethodList.map { it.packageName }

    fun open(c: Context, plan: Plan): Set<String> {
        val s = settings(c)
        return if (plan.blockSettings) essential(c) + (plan.allowed - s) else essential(c) + plan.allowed + s
    }

    /** Apps the user can add to the open list. */
    fun choices(c: Context): List<Pair<String, String>> {
        val skip = essential(c) + settings(c)
        val pm = c.packageManager
        return pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
            .filter { it.first !in skip }.distinctBy { it.first }.sortedBy { it.second.lowercase() }
    }

    fun callIntent(): Intent = Intent(Intent.ACTION_DIAL).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    fun messageIntent(c: Context): Intent = messages(c)?.let(c.packageManager::getLaunchIntentForPackage)
        ?: Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
}
