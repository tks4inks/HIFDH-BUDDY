import XCTest
@testable import SafhaRecall

final class CommitmentTests: XCTestCase {
    private func at(_ day: Int, _ h: Int, _ m: Int = 0) -> Date {
        Calendar(identifier: .gregorian).date(from: DateComponents(year: 2027, month: 1, day: day, hour: h, minute: m))!
    }
    private let six = Plan(enabled: true, minute: 360)
    private func met(_ day: Int) -> Practice { Practice(date: String(format: "2027-01-%02d", day), seconds: 1200, goalSeconds: 1200, met: true) }

    func testLocksFromTheAlarmUntilTheGoal() {
        let c = Commitment().changed(to: six, now: at(1, 5))
        XCTAssertFalse(c.locked(at(1, 5, 59), Practice()))
        XCTAssertTrue(c.locked(at(1, 6), Practice()))
        XCTAssertFalse(c.locked(at(1, 6), met(1)))
        XCTAssertTrue(c.locked(at(2, 6), met(1)))
        XCTAssertFalse(c.locked(at(2, 0), Practice()))
    }

    func testFirstLockIsTomorrowWhenTheTimeHasPassed() {
        let c = Commitment().changed(to: six, now: at(1, 10))
        XCTAssertFalse(c.locked(at(1, 11), Practice()))
        XCTAssertTrue(c.locked(at(2, 6), Practice()))
    }

    func testEasierChangesWaitUntilTomorrow() {
        let c = Commitment().changed(to: six, now: at(1, 5)).changed(to: Plan(enabled: false, minute: 360), now: at(1, 5, 55))
        XCTAssertTrue(c.locked(at(1, 6), Practice()))
        XCTAssertFalse(c.locked(at(2, 6), Practice()))
        let later = Commitment().changed(to: six, now: at(1, 5)).changed(to: Plan(enabled: true, minute: 1200), now: at(1, 5, 55))
        XCTAssertTrue(later.locked(at(1, 6), Practice()))
        XCTAssertFalse(later.locked(at(2, 6), Practice()))
        XCTAssertTrue(later.locked(at(2, 20), Practice()))
    }

    func testAlarmSkipsADayAlreadyDone() {
        let c = Commitment().changed(to: six, now: at(1, 5))
        XCTAssertEqual(c.nextAlarm(at(1, 5), Practice()), at(1, 6))
        XCTAssertEqual(c.nextAlarm(at(1, 5), met(1)), at(2, 6))
    }
}
