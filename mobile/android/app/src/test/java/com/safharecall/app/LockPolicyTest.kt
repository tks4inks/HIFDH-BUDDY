package com.safharecall.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime

class LockPolicyTest {
    private fun at(day: Int, h: Int, m: Int = 0) = LocalDateTime.of(2027, 1, day, h, m)
    private fun met(day: Int) = Practice("2027-01-%02d".format(day), 1200, 1200, true)
    private val six = Plan(enabled = true, minute = 360, allowed = setOf("maps"))
    private val none = Practice()
    private val c = Commitment().change(six, at(1, 5))

    @Test fun locksFromTheAlarmUntilTheGoal() {
        assertFalse(c.locked(at(1, 5, 59), none))
        assertTrue(c.locked(at(1, 6), none))
        assertTrue(c.locked(at(1, 23, 59), none.copy(date = "2027-01-01", seconds = 1199)))
        assertFalse(c.locked(at(1, 6), met(1)))
        assertFalse("a new day starts open", c.locked(at(2, 0), none))
        assertTrue("yesterday's practice does not count", c.locked(at(2, 6), met(1)))
    }

    @Test fun firstLockIsTomorrowWhenTheTimeHasPassed() {
        val late = Commitment().change(six, at(1, 10))
        assertFalse(late.locked(at(1, 11), none))
        assertEquals(at(2, 6), late.nextAlarm(at(1, 10)))
        assertTrue(late.locked(at(2, 6), none))
    }

    @Test fun easierChangesWaitUntilTomorrow() {
        for (easier in listOf(six.copy(enabled = false), six.copy(minute = 1200), six.copy(blockSettings = false), six.copy(allowed = setOf("maps", "video")))) {
            val x = c.change(easier, at(1, 5, 55))
            assertEquals(six, x.on(at(1, 6).toLocalDate()))
            assertTrue(x.locked(at(1, 6), none))
            assertEquals(easier, x.on(at(2, 6).toLocalDate()))
        }
    }

    @Test fun harderChangesApplyAtOnce() {
        val x = c.change(six.copy(minute = 330, allowed = emptySet()), at(1, 5))
        assertTrue(x.locked(at(1, 5, 30), none))
        assertNull(x.next)
    }

    @Test fun anEarlierTimeThatHasPassedDoesNotLockWithoutWarning() {
        val evening = Commitment().change(six.copy(minute = 1200), at(1, 9))
        assertFalse(evening.change(six, at(1, 10)).locked(at(1, 10, 1), none))
    }

    @Test fun turningOffStopsTheAlarmFromTomorrow() {
        val x = c.change(six.copy(enabled = false), at(1, 5))
        assertEquals(at(1, 6), x.nextAlarm(at(1, 5)))
        assertNull(x.nextAlarm(at(1, 7)))
    }
}
