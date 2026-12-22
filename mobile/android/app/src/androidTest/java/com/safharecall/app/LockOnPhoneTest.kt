package com.safharecall.app

import android.app.ActivityManager
import android.content.Intent
import android.os.SystemClock
import android.provider.Settings
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.time.LocalDate
import java.time.LocalDateTime
import java.util.regex.Pattern

/** Runs the real lock on a phone or emulator. CI grants the permissions first (mobile/android/test-lock.sh). */
@RunWith(AndroidJUnit4::class)
class LockOnPhoneTest {
    private val ins = InstrumentationRegistry.getInstrumentation()
    private val app = ins.targetContext
    private val phone = UiDevice.getInstance(ins)
    private val store = Store(app)
    private val today = LocalDate.now().toString()

    @Before fun fresh() {
        phone.wakeUp()
        phone.pressHome()
        store.practice = Practice(today, 0, 1200, false)
    }

    @After fun open() {
        store.commitment = Commitment()
        ins.runOnMainSync { LockService.sync(app) }
        SystemClock.sleep(1500)
    }

    private fun lockNow() {
        store.commitment = Commitment(Plan(enabled = true, minute = 0))
        app.startActivity(Intent(app, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        waitFor("our app") { phone.currentPackageName == app.packageName }
        SystemClock.sleep(1500)
        phone.pressHome()
        lockScreen()
    }

    private fun launch(i: Intent) = runCatching { app.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)) }
    private fun lockScreen() = assertNotNull("lock screen", phone.wait(Until.findObject(By.text("Time for your two pages")), 12_000))
    private fun shot(name: String) { phone.takeScreenshot(File(app.getExternalFilesDir(null), "$name.png")) }
    private fun waitFor(what: String, ms: Long = 12_000, ok: () -> Boolean) {
        val end = SystemClock.uptimeMillis() + ms
        while (!ok()) { assertTrue("waited for $what, front is ${phone.currentPackageName}", SystemClock.uptimeMillis() < end); SystemClock.sleep(200) }
    }

    /** The first open asks where to revise. Skipping it brings the Today page. */
    private fun pagesLoad() {
        assertNotNull("the pages load", phone.wait(Until.findObject(By.text(Pattern.compile("(?s).*(Where are you revising|flashcards).*"))), 40_000))
        js(current(), "document.querySelector('[data-skip]')?.click()")
        assertNotNull("Today shows", phone.wait(Until.findObject(By.textContains("flashcards")), 40_000))
    }

    @Test fun coversOtherAppsAndLeavesCallsOpen() {
        assumeTrue(!Owner.active(app))
        lockNow()
        shot("lock")
        launch(Intent(Settings.ACTION_SETTINGS))
        SystemClock.sleep(3000)
        lockScreen()
        phone.pressBack()
        lockScreen()
        phone.findObject(By.text("Call")).click()
        waitFor("the dialer") { phone.currentPackageName == Apps.dialer(app) }
        SystemClock.sleep(4000)
        assertEquals("the dialer is never covered", Apps.dialer(app), phone.currentPackageName)
        shot("dialer")
    }

    @Test fun opensWhenThePagesReportTheGoal() {
        assumeTrue(!Owner.active(app))
        lockNow()
        phone.findObject(By.text("Start revising")).click()
        pagesLoad()
        shot("pages")
        val main = current()
        js(main, "dispatchEvent(new CustomEvent('safha:practice',{detail:{date:'$today',seconds:600,goalSeconds:1200,met:false}}))")
        SystemClock.sleep(1000)
        assertEquals(600, store.practice.seconds)
        assertTrue(store.locked())
        js(main, "document.querySelector('[data-lock]').click()")
        SystemClock.sleep(2500)
        shot("settings")
        js(main, "document.querySelector('#lock').close();dispatchEvent(new CustomEvent('safha:practice',{detail:{date:'$today',seconds:1200,goalSeconds:1200,met:true}}))")
        waitFor("the lock to end") { !store.locked() }
        launch(Intent(Settings.ACTION_SETTINGS))
        waitFor("Settings") { phone.currentPackageName == "com.android.settings" }
        SystemClock.sleep(3000)
        assertEquals("nothing is covered any more", "com.android.settings", phone.currentPackageName)
    }

    @Test fun revisingIsCountedByThePagesAndReachesTheLock() {
        assumeTrue(!Owner.active(app))
        app.startActivity(Intent(app, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        pagesLoad()
        store.practice = Practice()
        js(current(), "location.hash='#/q/b/1'")
        waitFor("practice time", 45_000) {
            phone.swipe(phone.displayWidth / 2, phone.displayHeight * 2 / 3, phone.displayWidth / 2, phone.displayHeight / 2, 20)
            SystemClock.sleep(1000)
            store.practice.date == today && store.practice.seconds >= 5
        }
        assertTrue(store.practice.goalSeconds >= 60)
        shot("quiz")
    }

    @Test fun alarmLocksThePhoneByItself() {
        assumeTrue(!Owner.active(app))
        val at = LocalDateTime.now().plusMinutes(if (LocalDateTime.now().second > 45) 2 else 1)
        store.commitment = Commitment().change(Plan(enabled = true, minute = at.hour * 60 + at.minute), LocalDateTime.now())
        ins.runOnMainSync { Alarms.schedule(app) }
        launch(Intent(Settings.ACTION_SETTINGS))
        assertNotNull("the alarm brings the lock", phone.wait(Until.findObject(By.text("Time for your two pages")), 130_000))
        phone.findObject(By.text("Stop the sound")).click()
    }

    @Test fun fullLockModeIsHeldByAndroid() {
        assumeTrue(Owner.active(app))
        lockNow()
        val am = app.getSystemService(ActivityManager::class.java)
        waitFor("lock task mode") { am.lockTaskModeState == ActivityManager.LOCK_TASK_MODE_LOCKED }
        shot("full")
        launch(Intent(Settings.ACTION_SETTINGS))
        SystemClock.sleep(2500)
        assertTrue("Android refuses Settings", phone.currentPackageName != "com.android.settings")
        phone.pressHome()
        lockScreen()
        phone.findObject(By.text("Call")).click()
        waitFor("the dialer") { phone.currentPackageName == Apps.dialer(app) }
        store.practice = Practice(today, 1200, 1200, true)
        waitFor("the lock to end") { am.lockTaskModeState == ActivityManager.LOCK_TASK_MODE_NONE }
        phone.pressHome()
        launch(Intent(Settings.ACTION_SETTINGS))
        waitFor("Settings") { phone.currentPackageName == "com.android.settings" }
        ins.runOnMainSync { Owner.leave(app) }
        assertTrue(!Owner.active(app))
    }

    private fun current(): MainActivity {
        var a: MainActivity? = null
        ins.runOnMainSync {
            a = androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry.getInstance()
                .getActivitiesInStage(androidx.test.runner.lifecycle.Stage.RESUMED).filterIsInstance<MainActivity>().first()
        }
        return a!!
    }
    private fun js(a: MainActivity, code: String) { ins.runOnMainSync { a.web.evaluateJavascript(code, null) } }
}
