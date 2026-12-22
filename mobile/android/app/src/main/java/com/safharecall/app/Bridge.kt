package com.safharecall.app

import android.Manifest
import android.app.AppOpsManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.os.Bundle
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime

/** Answers site/native.js. Each message is {id, call, args}. Each answer is {id, value}. Events are {event, value}. */
class Bridge(private val a: MainActivity) : WebViewCompat.WebMessageListener {
    private var page: JavaScriptReplyProxy? = null
    private var ears: SpeechRecognizer? = null
    private var waitingLang: String? = null

    override fun onPostMessage(v: WebView, m: WebMessageCompat, origin: Uri, isMainFrame: Boolean, reply: JavaScriptReplyProxy) {
        if (!isMainFrame) return
        page = reply
        val j = JSONObject(m.data ?: return)
        val args = j.optJSONObject("args") ?: JSONObject()
        val value: Any? = when (j.getString("call")) {
            "state" -> state()
            "setPlan" -> setPlan(args)
            "apps" -> apps()
            "grant" -> { grant(args.getString("id")); null }
            "leaveOwner" -> { if (!Store(a).locked()) Owner.leave(a); state() }
            "practice" -> { practice(args); null }
            "openUrl" -> { a.openOutside(Uri.parse(args.getString("url"))); null }
            "listen" -> { listen(args.getString("lang")); null }
            "unlisten" -> { ears?.stopListening(); null }
            else -> null
        }
        if (j.has("id")) reply.postMessage(JSONObject().put("id", j.getInt("id")).put("value", value ?: JSONObject.NULL).toString())
    }

    fun changed() = event("state", state())
    private fun event(name: String, value: Any) { page?.postMessage(JSONObject().put("event", name).put("value", value).toString()) }

    /* ---------- plan ---------- */

    private fun state(): JSONObject {
        val store = Store(a)
        val c = store.commitment.settle(LocalDate.now())
        return JSONObject().put("platform", "android").put("locked", store.locked()).put("full", Owner.active(a))
            .put("plan", Store.json(c.plan)).put("next", c.next?.let(Store::json) ?: JSONObject.NULL)
            .put("startsOn", c.startsOn?.toString() ?: JSONObject.NULL)
            .put("grants", JSONArray(grants().map { JSONObject().put("id", it.id).put("name", it.name).put("why", it.why).put("ok", it.ok) }))
    }

    private fun setPlan(j: JSONObject): JSONObject {
        val store = Store(a)
        store.commitment = store.commitment.change(Store.plan(j), LocalDateTime.now())
        Alarms.schedule(a)
        LockService.sync(a)
        return state()
    }

    private fun apps(): JSONArray {
        val c = Store(a).commitment
        val on = (c.next ?: c.plan).allowed
        return JSONArray(Apps.choices(a).map { (id, name) -> JSONObject().put("id", id).put("name", name).put("on", id in on) })
    }

    private fun practice(j: JSONObject) {
        val store = Store(a)
        val was = store.locked()
        store.practice = Practice(j.getString("date"), j.getInt("seconds"), j.getInt("goalSeconds"), j.getBoolean("met"))
        if (was && !store.locked()) { LockService.sync(a); changed() }
    }

    /* ---------- permissions ---------- */

    private class Grant(val id: String, val name: String, val why: String, val ok: Boolean)

    private fun has(p: String) = a.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

    private fun usageAllowed(): Boolean {
        @Suppress("DEPRECATION")
        return a.getSystemService(AppOpsManager::class.java)
            .checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), a.packageName) == AppOpsManager.MODE_ALLOWED
    }

    private fun grants() = listOfNotNull(
        Grant("alarm", "Alarms", "So the alarm rings on the minute.", Alarms.canBeExact(a)),
        Grant("usage", "Usage access", "So the lock can tell which app is open. This stays on your phone.", usageAllowed()),
        Grant("overlay", "Display over other apps", "So the lock screen can come in front of a blocked app.", Settings.canDrawOverlays(a)),
        if (Build.VERSION.SDK_INT >= 33) Grant("notify", "Notifications", "So you can see that the lock is on.", has(Manifest.permission.POST_NOTIFICATIONS)) else null,
    )

    private fun grant(id: String) {
        val mine = Uri.parse("package:${a.packageName}")
        val i = when (id) {
            "alarm" -> if (Build.VERSION.SDK_INT >= 31) Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, mine) else return
            "usage" -> Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
            "overlay" -> Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, mine)
            "notify" -> return if (Build.VERSION.SDK_INT >= 33) a.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1) else Unit
            "info" -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, mine)
            else -> return
        }
        runCatching { a.startActivity(i) }
    }

    fun permission(code: Int, ok: Boolean) {
        if (code == 1) return changed()
        val lang = waitingLang ?: return
        waitingLang = null
        if (ok) listen(lang) else speech("error", "not-allowed")
    }

    /* ---------- speech to text, one phrase at a time ---------- */

    private fun speech(type: String, text: String = "") = event("speech", JSONObject().put("type", type).put("text", text))

    private fun listen(lang: String) {
        if (!SpeechRecognizer.isRecognitionAvailable(a)) return speech("error", "service-not-allowed")
        if (!has(Manifest.permission.RECORD_AUDIO)) {
            waitingLang = lang
            return a.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 2)
        }
        ears?.destroy()
        ears = SpeechRecognizer.createSpeechRecognizer(a).apply {
            setRecognitionListener(object : RecognitionListener {
                private fun heard(b: Bundle?) =
                    b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.takeIf { it.isNotBlank() }?.let { speech("result", it) }
                override fun onPartialResults(b: Bundle?) { heard(b) }
                override fun onResults(b: Bundle?) { heard(b); speech("end") }
                override fun onError(e: Int) = speech("error", when (e) {
                    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> "network"
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "not-allowed"
                    SpeechRecognizer.ERROR_AUDIO -> "audio-capture"
                    12, 13 -> "language-not-supported"
                    else -> "no-speech"
                })
                override fun onReadyForSpeech(b: Bundle?) = Unit
                override fun onBeginningOfSpeech() = Unit
                override fun onRmsChanged(v: Float) = Unit
                override fun onBufferReceived(b: ByteArray?) = Unit
                override fun onEndOfSpeech() = Unit
                override fun onEvent(t: Int, b: Bundle?) = Unit
            })
            startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true))
        }
    }

    fun close() { ears?.destroy(); ears = null }
}
