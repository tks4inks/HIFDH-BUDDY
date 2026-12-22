import ManagedSettings
import ManagedSettingsUI
import UIKit

/// The screen iOS shows in place of a blocked app.
final class Shield: ShieldConfigurationDataSource {
    private var screen: ShieldConfiguration {
        let p = Shared.practice
        let done = p.date == Day.name(Date()) ? p.seconds / 60 : 0
        let deep = UIColor(red: 0.043, green: 0.29, blue: 0.4, alpha: 1)
        let page = UIColor(red: 0.87, green: 0.953, blue: 0.988, alpha: 1)
        return ShieldConfiguration(
            backgroundColor: deep,
            icon: UIImage(systemName: "book.fill")?.withTintColor(page, renderingMode: .alwaysOriginal),
            title: .init(text: "Time for your two pages", color: .white),
            subtitle: .init(text: "\(done) of \((p.goalSeconds + 59) / 60) minutes done today. Open Safha Recall to finish.", color: .white),
            primaryButtonLabel: .init(text: "OK", color: deep),
            primaryButtonBackgroundColor: page
        )
    }

    override func configuration(shielding application: Application) -> ShieldConfiguration { screen }
    override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration { screen }
    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration { screen }
    override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration { screen }
}
