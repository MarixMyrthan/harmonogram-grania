import Foundation
import SwiftUI
import WidgetKit

private let group = "group.pl.marixmyrthan.harmonogramgrania"

struct ScheduleEntry: TimelineEntry {
    let date: Date
    let selectedDay: String?
}
struct ScheduleProvider: TimelineProvider {
    func placeholder(in context: Context) -> ScheduleEntry {
        ScheduleEntry(date: Date(), selectedDay: nil)
    }
    func getSnapshot(in context: Context, completion: @escaping (ScheduleEntry) -> Void) {
        completion(entry())
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<ScheduleEntry>) -> Void) {
        completion(Timeline(entries: [entry()], policy: .never))
    }
    private func entry() -> ScheduleEntry {
        guard FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) != nil,
              let raw = UserDefaults(suiteName: group)?.string(forKey: "pinned_day"),
              raw.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil else {
            return ScheduleEntry(date: Date(), selectedDay: nil)
        }
        let parts = raw.split(separator: "-")
        return ScheduleEntry(date: Date(), selectedDay: "\(parts[2]).\(parts[1]).\(parts[0])")
    }
}

struct ScheduleView: View {
    let entry: ScheduleEntry
    private var content: some View {
        VStack(alignment: .leading, spacing: 7) {
            Label("Harmonogram grania", systemImage: "gamecontroller.fill")
                .font(.caption.weight(.semibold))
            Spacer(minLength: 0)
            Text(entry.selectedDay ?? "Nie wybrano terminu")
                .font(.title2.weight(.bold)).minimumScaleFactor(0.65)
            Text("Ręcznie wybrana data")
                .font(.caption2)
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(4)
    }
    var body: some View {
        if #available(iOS 17.0, *) {
            content.containerBackground(Color(red: 0.30, green: 0.11, blue: 0.58), for: .widget)
        } else {
            content.padding().background(Color(red: 0.30, green: 0.11, blue: 0.58))
        }
    }
}

@main
struct ScheduleWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "ScheduleWidget", provider: ScheduleProvider()) { entry in
            ScheduleView(entry: entry)
        }
        .configurationDisplayName("Wybrany termin")
        .description("Ręcznie przypięta data z Harmonogramu grania.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
