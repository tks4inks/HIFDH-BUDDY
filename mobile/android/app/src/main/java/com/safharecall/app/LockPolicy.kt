package com.safharecall.app

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime

/** What the account holder committed to. [minute] is the alarm time in minutes after midnight. */
data class Plan(
    val enabled: Boolean = false,
    val minute: Int = 6 * 60,
    val blockSettings: Boolean = true,
    val allowed: Set<String> = emptySet(),
)

/** Practice reported by the revision pages. The pages own the counting and the goal. */
data class Practice(val date: String = "", val seconds: Int = 0, val goalSeconds: Int = 20 * 60, val met: Boolean = false)

/** [next] replaces [plan] from [nextFrom] on. [startsOn] is the first day the lock may run. */
data class Commitment(
    val plan: Plan = Plan(),
    val next: Plan? = null,
    val nextFrom: LocalDate? = null,
    val startsOn: LocalDate? = null,
) {
    fun on(day: LocalDate): Plan = if (next != null && nextFrom != null && !day.isBefore(nextFrom)) next else plan

    /** Moves a waiting change into place once its day has come. */
    fun settle(day: LocalDate): Commitment =
        if (next != null && nextFrom != null && !day.isBefore(nextFrom)) copy(plan = next, next = null, nextFrom = null) else this

    /**
     * Anything that makes the commitment easier waits until tomorrow, so it can't be used to escape today's lock.
     * An earlier time that has already passed also waits, so that the phone does not lock without warning.
     */
    fun change(to: Plan, now: LocalDateTime): Commitment {
        val today = now.toLocalDate()
        val c = settle(today)
        val from = c.plan
        val nowMinute = now.hour * 60 + now.minute
        if (!from.enabled) return c.copy(
            plan = to, next = null, nextFrom = null,
            startsOn = if (to.minute > nowMinute) today else today.plusDays(1),
        )
        if (to == from) return c.copy(next = null, nextFrom = null)
        val harder = to.enabled && to.minute <= from.minute && (to.minute == from.minute || to.minute > nowMinute) &&
            (to.blockSettings || !from.blockSettings) && from.allowed.containsAll(to.allowed)
        return if (harder) c.copy(plan = to, next = null, nextFrom = null) else c.copy(next = to, nextFrom = today.plusDays(1))
    }

    /** Locked from the alarm until the goal is met. A new day always starts unlocked. */
    fun locked(now: LocalDateTime, practice: Practice): Boolean {
        val day = now.toLocalDate()
        val p = on(day)
        if (!p.enabled || (startsOn != null && day.isBefore(startsOn))) return false
        if (now.hour * 60 + now.minute < p.minute) return false
        return !(practice.met && practice.date == day.toString())
    }

    fun nextAlarm(now: LocalDateTime): LocalDateTime? = (0L..2L).map { now.toLocalDate().plusDays(it) }.firstNotNullOfOrNull { day ->
        val p = on(day)
        val at = day.atTime(LocalTime.of(p.minute / 60, p.minute % 60))
        at.takeIf { p.enabled && it.isAfter(now) && (startsOn == null || !day.isBefore(startsOn)) }
    }
}
