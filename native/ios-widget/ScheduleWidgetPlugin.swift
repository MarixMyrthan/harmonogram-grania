import Foundation
import Capacitor
import WidgetKit

@objc(ScheduleWidgetPlugin)
public class ScheduleWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ScheduleWidgetPlugin"
    public let jsName = "ScheduleWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setDate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise)
    ]
    private let group = "group.pl.marixmyrthan.harmonogramgrania"
    private let key = "pinned_day"
    private func sharedDefaults() -> UserDefaults? {
        guard FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) != nil else { return nil }
        return UserDefaults(suiteName: group)
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": sharedDefaults() != nil])
    }

    @objc func setDate(_ call: CAPPluginCall) {
        guard let day = call.getString("day"),
              day.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil,
              let defaults = sharedDefaults() else {
            call.reject("Invalid date or App Group unavailable"); return
        }
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.calendar = Calendar(identifier: .gregorian)
        format.timeZone = TimeZone(secondsFromGMT: 0)
        format.dateFormat = "yyyy-MM-dd"
        format.isLenient = false
        guard let date = format.date(from: day), format.string(from: date) == day else {
            call.reject("Invalid date"); return
        }
        // Only a manually chosen date leaves the app's private storage.
        defaults.set(day, forKey: key)
        WidgetCenter.shared.reloadTimelines(ofKind: "ScheduleWidget")
        call.resolve()
    }

    @objc func clear(_ call: CAPPluginCall) {
        guard let defaults = sharedDefaults() else {
            call.reject("App Group unavailable"); return
        }
        defaults.removeObject(forKey: key)
        WidgetCenter.shared.reloadTimelines(ofKind: "ScheduleWidget")
        call.resolve()
    }
}

final class ScheduleBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(ScheduleWidgetPlugin())
    }
}
