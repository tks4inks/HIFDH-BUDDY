import Foundation

/// What the account holder committed to. `minute` is the alarm time in minutes after midnight.
struct Plan: Codable, Equatable {
    var enabled = false
    var minute = 6 * 60
}

/// Practice reported by the revision pages. The pages own the counting and the goal.
struct Practice: Codable, Equatable {
    var date = ""
    var seconds = 0
    var goalSeconds = 20 * 60
    var met = false
}

/// `next` replaces `plan` from the day `nextFrom` on. `startsOn` is the first day the lock may run.
/// Days are "yyyy-MM-dd", which sort in date order. The Android app follows the same rules in LockPolicy.kt.
struct Commitment: Codable, Equatable {
    var plan = Plan()
    var next: Plan?
    var nextFrom: String?
    var startsOn: String?

    func on(_ day: String) -> Plan {
        if let next, let nextFrom, day >= nextFrom { return next }
        return plan
    }

    func settled(_ day: String) -> Commitment {
        guard let next, let nextFrom, day >= nextFrom else { return self }
        return Commitment(plan: next, startsOn: startsOn)
    }

    /// Anything that makes the commitment easier waits until tomorrow, so it can't be used to escape today's lock.
    /// An earlier time that has already passed also waits, so that the phone does not lock without warning.
    func changed(to: Plan, now: Date) -> Commitment {
        let today = Day.name(now), tomorrow = Day.name(Day.after(now)), minute = Day.minute(now)
        var c = settled(today)
        let from = c.plan
        c.next = nil
        c.nextFrom = nil
        if !from.enabled {
            c.plan = to
            c.startsOn = to.minute > minute ? today : tomorrow
        } else if to != from {
            if to.enabled && to.minute < from.minute && to.minute > minute {
                c.plan = to
            } else {
                c.next = to
                c.nextFrom = tomorrow
            }
        }
        return c
    }

    /// Locked from the alarm until the goal is met. A new day always starts unlocked.
    func locked(_ now: Date, _ practice: Practice) -> Bool {
        let day = Day.name(now), p = on(day)
        guard p.enabled, startsOn.map({ day >= $0 }) ?? true, Day.minute(now) >= p.minute else { return false }
        return !(practice.met && practice.date == day)
    }

    func nextAlarm(_ now: Date, _ practice: Practice) -> Date? {
        for i in 0...2 {
            let date = Day.after(now, i), day = Day.name(date), p = on(day)
            guard p.enabled, startsOn.map({ day >= $0 }) ?? true, !(practice.met && practice.date == day),
                  let at = Calendar.current.date(bySettingHour: p.minute / 60, minute: p.minute % 60, second: 0, of: date)
            else { continue }
            if at > now { return at }
        }
        return nil
    }
}

enum Day {
    private static let calendar = Calendar(identifier: .gregorian)
    static func name(_ d: Date) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }
    static func minute(_ d: Date) -> Int {
        let c = calendar.dateComponents([.hour, .minute], from: d)
        return c.hour! * 60 + c.minute!
    }
    static func after(_ d: Date, _ days: Int = 1) -> Date { calendar.date(byAdding: .day, value: days, to: d)! }
}
