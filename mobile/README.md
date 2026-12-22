# Safha Recall on phones

Two small apps, one for Android and one for iPhone. Both carry the files in `site/`, so they work offline and show the same pages as the website. Each adds what a website can't do: a daily alarm, and a lock that stays on until the day's practice is done.

## How the lock works

1. At the time the user chose, the alarm rings and the phone locks.
2. Revision time counts toward the daily goal. The counting and the goal belong to the pages (`safha:practice` event), not to these apps.
3. When the goal is reached the lock ends at once. It also always ends at midnight, so a fault can never lock a phone for good.
4. Turning the lock off, choosing a later time or opening more apps takes effect the next day. A harder commitment takes effect at once.

The rules are in `android/.../LockPolicy.kt` and `ios/Shared/Commitment.swift`. Keep the two the same.

## What each phone can enforce

| | Android, normal lock | Android, full lock mode | iPhone |
|---|---|---|---|
| How it is set up | Install, allow 4 permissions | One command from a computer, on a phone with no accounts yet | Install, allow alarms and Screen Time |
| Alarm | Rings in silent mode | The same | iOS 26 and later: rings in silent mode and Focus. Older: a notification |
| Other apps | Covered within about a second | Android refuses to open them | Covered by Apple's Screen Time shield |
| Always open | Calls, messages, clock, apps chosen in setup | The same | Phone, plus the apps chosen in setup |
| Ways out before the goal | Safe mode, or removing the app from a computer | Erasing the phone | Settings, Screen Time, then turn off access for this app |

No app from a store can close the last row. [Android](https://developer.android.com/work/dpc/dedicated-devices/lock-task-mode) keeps a true lock for apps that manage the whole device. On iPhone, [Apple staff say](https://developer.apple.com/forums/thread/729717) that a lock people set for themselves can be revoked in Settings at any time. Only a child's phone, approved by a parent through Family Sharing, holds more firmly.

The Android lock never covers a phone call, whichever app carries it.

### Full lock mode on Android

For someone who wants a lock with no way out, on their own phone. Android only allows it while the phone has no Google or other account on it, which normally means right after a reset. Install the app, turn on USB debugging, connect a computer that has `adb`, then:

```
adb shell dpm set-device-owner com.safharecall.app/.Owner
```

To undo it, turn off the daily lock, wait until the next day, open the lock settings and choose "Leave full lock mode".

## Build

GitHub builds and tests both apps on each push (`.github/workflows/mobile.yml`). The Android test app is under the run's artifacts as `android-test-app`. Running the workflow by hand also puts it in a draft release. Each test app is signed with a throwaway key, so remove the old one before installing a new one.

- Android: `cd mobile/android && ./gradlew assembleDebug`. `./test-lock.sh` runs the lock on a connected test phone or emulator.
- Android release: set `SAFHA_KEYSTORE`, `SAFHA_KEYSTORE_PASSWORD`, `SAFHA_KEY_ALIAS` and `SAFHA_KEY_PASSWORD`, then `./gradlew bundleRelease`. Never commit the key.
- iPhone: on a Mac with Xcode 26 or later, `brew install xcodegen`, `cd mobile/ios && xcodegen`, open `SafhaRecall.xcodeproj`, choose your team, and run.

The site's address is `API` at the top of `site/native.js`. Accounts and leaderboards use it. Change it, then build the apps again, if the site moves to another address.

## Before the stores

Only the owner of the app can do these.

- Google Play: a Play Console account. State in the listing and the app that usage access is used for the lock. The app does not use the Accessibility API, which [Android 17 closes to apps like this](https://thehackernews.com/2026/10/android-17-advanced-protection-locks.html) when Advanced Protection is on.
- Outside Google Play: from 2027 Android [asks for a verified developer](https://developer.android.com/blog/posts/android-developer-verification-rolling-out-to-all-developers-on-play-console-and-android-developer-console) in every country. It already does in Brazil, Indonesia, Singapore and Thailand.
- App Store: a paid Apple Developer account, then [Apple's permission](https://developer.apple.com/contact/request/family-controls-distribution) to use Family Controls. Ask for `com.safharecall.app`, `com.safharecall.app.monitor` and `com.safharecall.app.shield`. Without it the lock can't be published.
- Both stores ask for a privacy policy.
- `com.safharecall.app` is a placeholder name. It can't be changed after the first release.
