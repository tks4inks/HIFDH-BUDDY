package com.safharecall.app

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build

/**
 * Full lock mode. A phone's owner can make this app the "device owner" with one command from a computer
 * (see mobile/README.md). Android then enforces the lock itself, with lock task mode.
 */
class Owner : DeviceAdminReceiver() {
    companion object {
        private fun dpm(c: Context) = c.getSystemService(DevicePolicyManager::class.java)
        private fun admin(c: Context) = ComponentName(c, Owner::class.java)
        private fun home(c: Context) = ComponentName(c, "${Owner::class.java.`package`!!.name}.LockHome")

        fun active(c: Context) = dpm(c).isDeviceOwnerApp(c.packageName)

        fun lock(c: Context, open: Set<String>) {
            val d = dpm(c)
            d.setLockTaskPackages(admin(c), open.toTypedArray())
            // Notifications stay on so that an incoming call shows while the screen is in use. That needs Home,
            // which leads back to the lock screen.
            if (Build.VERSION.SDK_INT >= 28) d.setLockTaskFeatures(
                admin(c),
                DevicePolicyManager.LOCK_TASK_FEATURE_HOME or DevicePolicyManager.LOCK_TASK_FEATURE_NOTIFICATIONS or
                    DevicePolicyManager.LOCK_TASK_FEATURE_KEYGUARD or DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS or
                    DevicePolicyManager.LOCK_TASK_FEATURE_SYSTEM_INFO,
            )
            alias(c, PackageManager.COMPONENT_ENABLED_STATE_ENABLED)
            val filter = IntentFilter(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                addCategory(Intent.CATEGORY_DEFAULT)
            }
            d.addPersistentPreferredActivity(admin(c), filter, home(c))
            d.setUninstallBlocked(admin(c), c.packageName, true)
        }

        fun release(c: Context) {
            val d = dpm(c)
            d.clearPackagePersistentPreferredActivities(admin(c), c.packageName)
            alias(c, PackageManager.COMPONENT_ENABLED_STATE_DISABLED)
            d.setLockTaskPackages(admin(c), emptyArray())
            d.setUninstallBlocked(admin(c), c.packageName, false)
        }

        /** Gives the phone back to its normal state. Only offered while the lock is off. */
        @Suppress("DEPRECATION")
        fun leave(c: Context) {
            release(c)
            dpm(c).clearDeviceOwnerApp(c.packageName)
        }

        private fun alias(c: Context, state: Int) =
            c.packageManager.setComponentEnabledSetting(home(c), state, PackageManager.DONT_KILL_APP)
    }
}
