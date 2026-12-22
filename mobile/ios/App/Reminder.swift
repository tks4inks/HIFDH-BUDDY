import AlarmKit
import DeviceActivity
import FamilyControls
import SwiftUI
import UserNotifications

/// Sets the next alarm and the daily lock window.
@MainActor
enum Reminder {
    private static let id = UUID(uuidString: "5AF4A000-0000-4000-8000-000000000001")!
    private static let activity = DeviceActivityName("safha.daily")

    static func refresh() async {
        Lock.sync()
        window()
        await alarm()
    }

    /// The lock runs from the alarm to the end of the day. iOS needs a window of at least 15 minutes.
    private static func window() {
        let center = DeviceActivityCenter()
        let c = Shared.commitment.settled(Day.name(Date()))
        // From tomorrow on the waiting plan applies, and it is only written here once the app has been opened again.
        // The monitor checks the plan for the day itself, so an old window never locks at the wrong time.
        var minutes = Set<Int>()
        if c.plan.enabled { minutes.insert(c.plan.minute) }
        if let n = c.next, n.enabled { minutes.insert(n.minute) }
        center.stopMonitoring()
        for m in minutes {
            let start = min(m, 23 * 60 + 40)
            try? center.startMonitoring(
                DeviceActivityName("\(activity.rawValue).\(m)"),
                during: DeviceActivitySchedule(
                    intervalStart: DateComponents(hour: start / 60, minute: start % 60),
                    intervalEnd: DateComponents(hour: 23, minute: 59),
                    repeats: true
                )
            )
        }
    }

    private static func alarm() async {
        let at = Shared.commitment.nextAlarm(Date(), Shared.practice)
        UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
        if #available(iOS 26.0, *) {
            try? AlarmManager.shared.cancel(id: id)
            guard let at, AlarmManager.shared.authorizationState == .authorized else { return }
            let minute = Day.minute(at)
            let days: [Locale.Weekday] = [.monday, .tuesday, .wednesday, .thursday, .friday, .saturday, .sunday]
            let alert = AlarmPresentation.Alert(
                title: "Time for your two pages",
                stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.circle"),
                secondaryButton: AlarmButton(text: "Revise", textColor: .white, systemImageName: "book"),
                secondaryButtonBehavior: .custom
            )
            let look = AlarmAttributes<Nothing>(presentation: AlarmPresentation(alert: alert), tintColor: Color(red: 0.04, green: 0.42, blue: 0.59))
            // Weekly on every day, so it keeps ringing even if the app is not opened for a while.
            let schedule = Alarm.Schedule.relative(.init(time: .init(hour: minute / 60, minute: minute % 60), repeats: .weekly(days)))
            _ = try? await AlarmManager.shared.schedule(
                id: id, configuration: .alarm(schedule: schedule, attributes: look, secondaryIntent: OpenApp())
            )
        } else {
            guard let at else { return }
            let note = UNMutableNotificationContent()
            note.title = "Time for your two pages"
            note.body = "Your apps open again when today's practice is done."
            note.sound = .default
            let when = DateComponents(hour: Day.minute(at) / 60, minute: Day.minute(at) % 60)
            try? await UNUserNotificationCenter.current().add(
                UNNotificationRequest(identifier: "daily", content: note, trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: true))
            )
        }
    }

    // MARK: permissions

    static func alarmAllowed() async -> Bool {
        if #available(iOS 26.0, *) { return AlarmManager.shared.authorizationState == .authorized }
        return await UNUserNotificationCenter.current().notificationSettings().authorizationStatus == .authorized
    }

    static func allow(_ id: String) async {
        if id == "screen" {
            try? await AuthorizationCenter.shared.requestAuthorization(for: .individual)
        } else if #available(iOS 26.0, *) {
            if AlarmManager.shared.authorizationState == .denied { await openSettings() }
            else { _ = try? await AlarmManager.shared.requestAuthorization() }
        } else {
            let center = UNUserNotificationCenter.current()
            if await center.notificationSettings().authorizationStatus == .denied { await openSettings() }
            else { _ = try? await center.requestAuthorization(options: [.alert, .sound]) }
        }
    }

    private static func openSettings() async {
        if let u = URL(string: UIApplication.openSettingsURLString) { await UIApplication.shared.open(u) }
    }
}

@available(iOS 26.0, *)
struct Nothing: AlarmMetadata {}
