package com.safharecall.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime

/** The commitment and today's practice, kept on this phone. */
class Store(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("lock", Context.MODE_PRIVATE)

    var commitment: Commitment
        get() = prefs.getString("commitment", null)?.let(::JSONObject)?.let { j ->
            Commitment(
                plan(j.getJSONObject("plan")),
                j.optJSONObject("next")?.let(::plan),
                j.optString("nextFrom").ifEmpty { null }?.let(LocalDate::parse),
                j.optString("startsOn").ifEmpty { null }?.let(LocalDate::parse),
            )
        } ?: Commitment()
        set(c) = save("commitment", JSONObject().put("plan", json(c.plan)).put("next", c.next?.let(::json))
            .put("nextFrom", c.nextFrom?.toString()).put("startsOn", c.startsOn?.toString()))

    var practice: Practice
        get() = prefs.getString("practice", null)?.let(::JSONObject)?.let {
            Practice(it.getString("date"), it.getInt("seconds"), it.getInt("goalSeconds"), it.getBoolean("met"))
        } ?: Practice()
        set(p) = save("practice", JSONObject().put("date", p.date).put("seconds", p.seconds)
            .put("goalSeconds", p.goalSeconds).put("met", p.met))

    fun locked(now: LocalDateTime = LocalDateTime.now()) = commitment.locked(now, practice)

    // commit, not apply: the lock must survive the process being killed right after a change.
    private fun save(key: String, value: JSONObject) { prefs.edit().putString(key, value.toString()).commit() }

    companion object {
        fun json(p: Plan): JSONObject = JSONObject().put("enabled", p.enabled).put("minute", p.minute)
            .put("blockSettings", p.blockSettings).put("allowed", JSONArray(p.allowed.toList()))

        fun plan(j: JSONObject) = Plan(
            j.getBoolean("enabled"), j.getInt("minute").coerceIn(0, 1439), j.optBoolean("blockSettings", true),
            j.optJSONArray("allowed")?.let { a -> (0 until a.length()).map(a::getString).toSet() } ?: emptySet(),
        )
    }
}
