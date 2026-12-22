import FamilyControls
import SwiftUI

@main
struct SafhaApp: App {
    @Environment(\.scenePhase) private var phase
    @StateObject private var bridge = Bridge()
    @State private var open = Shared.open

    var body: some Scene {
        WindowGroup {
            Pages(bridge: bridge)
                .background(Color(red: 0.043, green: 0.29, blue: 0.4).ignoresSafeArea())
                .familyActivityPicker(
                    headerText: "Choose the apps that stay open. Include Safha Recall, Messages and FaceTime.",
                    isPresented: $bridge.picking, selection: $open
                )
                .onChange(of: bridge.picking) { showing in
                    if showing { open = Shared.open } else { bridge.picked(open) }
                }
        }
        .onChange(of: phase) { p in
            if p == .active { Task { await Reminder.refresh(); await bridge.changed() } }
        }
    }
}
