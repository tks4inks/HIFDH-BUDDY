#!/bin/bash
# Installs the app on the connected phone or emulator, allows what the lock needs, and runs the lock tests:
# first the normal lock, then full lock mode. Use a test device, not your own phone.
set -eu
cd "$(dirname "$0")"
P=com.safharecall.app
adb install -r -g app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell appops set $P GET_USAGE_STATS allow
adb shell appops set $P SYSTEM_ALERT_WINDOW allow
adb shell appops set $P SCHEDULE_EXACT_ALARM allow
run() { adb shell am instrument -w $P.test/androidx.test.runner.AndroidJUnitRunner | tee /tmp/lock-test.txt; grep -q '^OK' /tmp/lock-test.txt; }
ok=0
run || ok=1
adb shell dpm set-device-owner $P/.Owner
run || ok=1
adb pull /sdcard/Android/data/$P/files shots || true
ls -R shots
adb logcat -d -s SafhaLock AndroidRuntime > lock-log.txt
exit $ok
