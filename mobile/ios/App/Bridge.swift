import FamilyControls
import SwiftUI
import WebKit

/// Answers site/native.js. Each message is {id, call, args}. Each answer is {id, value}. Events are {event, value}.
@MainActor
final class Bridge: NSObject, ObservableObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    @Published var picking = false
    weak var web: WKWebView?
    private lazy var ears = Ears { [weak self] type, text in self?.send(["event": "speech", "value": ["type": type, "text": text]]) }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) async -> (Any?, String?) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == Files.scheme,
              let j = m.body as? [String: Any], let name = j["call"] as? String else { return (nil, "refused") }
        let value = await answer(name, j["args"] as? [String: Any] ?? [:])
        if let id = j["id"] { send(["id": id, "value": value ?? NSNull()]) }
        return (nil, nil)
    }

    private func answer(_ name: String, _ a: [String: Any]) async -> Any? {
        switch name {
        case "state": return await state()
        case "setPlan":
            let to = Plan(enabled: a["enabled"] as? Bool ?? false, minute: min(max(a["minute"] as? Int ?? 360, 0), Reminder.latest))
            Shared.commitment = Shared.commitment.changed(to: to, now: Date())
            await Reminder.refresh()
            return await state()
        case "practice":
            guard let date = a["date"] as? String, let s = a["seconds"] as? Int, let g = a["goalSeconds"] as? Int, let met = a["met"] as? Bool
            else { return nil }
            let before = Shared.practice
            Shared.practice = Practice(date: date, seconds: s, goalSeconds: g, met: met)
            // Reaching the goal opens the phone, and cancels today's alarm if it has not rung yet.
            if met != before.met || date != before.date { await Reminder.refresh(); await changed() }
        case "grant":
            await Reminder.allow(a["id"] as? String ?? "")
            await Reminder.refresh()
            await changed()
        case "pick":
            // While locked, the list of open apps can't be made longer.
            if Shared.locked { return nil }
            if AuthorizationCenter.shared.authorizationStatus != .approved { await Reminder.allow("screen") }
            picking = true
        case "openUrl":
            if let u = (a["url"] as? String).flatMap(URL.init(string:)), u.scheme == "https" { await UIApplication.shared.open(u) }
        case "listen": ears.start(a["lang"] as? String ?? "en-US")
        case "unlisten": ears.stop()
        default: break
        }
        return nil
    }

    private func state() async -> [String: Any] {
        let c = Shared.commitment.settled(Day.name(Date()))
        func json(_ p: Plan) -> [String: Any] { ["enabled": p.enabled, "minute": p.minute, "blockSettings": false, "allowed": [String]()] }
        let alarmOK = await Reminder.alarmAllowed()
        return [
            "platform": "ios", "locked": Shared.locked, "full": false,
            "plan": json(c.plan), "next": c.next.map(json) ?? NSNull(), "startsOn": c.startsOn ?? NSNull(),
            "allowedCount": Shared.open.applicationTokens.count,
            "grants": [
                ["id": "alarm", "name": "Alarms", "why": "So the alarm rings at your time.", "ok": alarmOK],
                ["id": "screen", "name": "Screen Time", "why": "So your other apps can be covered during the lock.",
                 "ok": AuthorizationCenter.shared.authorizationStatus == .approved],
            ],
        ]
    }

    func picked(_ s: FamilyActivitySelection) {
        guard !Shared.locked else { return }
        Shared.open = s
        Task { await changed() }
    }

    func changed() async { send(["event": "state", "value": await state()]) }

    private func send(_ m: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: m), let s = String(data: d, encoding: .utf8) else { return }
        web?.evaluateJavaScript("window.safhaNative?.(\(s))", completionHandler: nil)
    }

    func webView(_ web: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let u = a.request.url, u.scheme != Files.scheme else { return .allow }
        if u.scheme == "https" || u.scheme == "mailto" { await UIApplication.shared.open(u) }
        return .cancel
    }

    func webViewWebContentProcessDidTerminate(_ web: WKWebView) { web.reload() }
}
