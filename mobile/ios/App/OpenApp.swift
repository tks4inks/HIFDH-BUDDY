import AppIntents

/// The "Revise" button on the alarm.
struct OpenApp: LiveActivityIntent {
    static var title: LocalizedStringResource = "Open Safha Recall"
    static var openAppWhenRun = true
    func perform() async throws -> some IntentResult { .result() }
}
