import FamilyControls
import Foundation
import ManagedSettings

/// The commitment, today's practice and the open apps, shared by the app and its two extensions.
enum Shared {
    static let group = "group.com.safharecall.app"
    private static let box = UserDefaults(suiteName: group) ?? .standard

    static var commitment: Commitment { get { read("commitment") ?? Commitment() } set { write("commitment", newValue) } }
    static var practice: Practice { get { read("practice") ?? Practice() } set { write("practice", newValue) } }
    /// Apps chosen to stay open. Apple hides which apps these are, even from us.
    static var open: FamilyActivitySelection { get { read("open") ?? FamilyActivitySelection() } set { write("open", newValue) } }

    static var locked: Bool { commitment.locked(Date(), practice) }

    private static func read<T: Decodable>(_ key: String) -> T? {
        box.data(forKey: key).flatMap { try? JSONDecoder().decode(T.self, from: $0) }
    }
    private static func write<T: Encodable>(_ key: String, _ value: T) { box.set(try? JSONEncoder().encode(value), forKey: key) }
}

/// Puts Apple's Screen Time shield over other apps, or takes it away. iOS itself always leaves Phone usable.
enum Lock {
    private static let store = ManagedSettingsStore(named: .init("safha.daily"))

    static func sync() { Shared.locked ? on() : off() }

    private static func on() {
        let open = Shared.open
        store.shield.applicationCategories = .all(except: open.applicationTokens)
        store.shield.webDomainCategories = .all(except: open.webDomainTokens)
        store.application.denyAppRemoval = true
    }

    static func off() { store.clearAllSettings() }
}
