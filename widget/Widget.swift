import SwiftUI
import WidgetKit

// Reads the snapshot the app writes after every change. The sandbox grants
// read access to that one folder (see Widget.entitlements).

struct Snapshot: Decodable {
    struct Day: Decodable { let day: String; let heat: Int; let frozen: Bool }
    struct Item: Decodable { let title: String; let priority: String; let boss: Bool }
    let day: String
    let streak: Int
    let freezes: Int
    let lastCovered: String?
    let level: Int
    let rank: String
    let doneToday: Int
    let open: Int
    let heat: [Day]
    let tasks: [Item]

    static func load() -> Snapshot? {
        guard let home = getpwuid(getuid())?.pointee.pw_dir else { return nil }
        let path = String(cString: home) + "/Library/Application Support/dev.streakd.todo/widget.json"
        guard let data = FileManager.default.contents(atPath: path) else { return nil }
        return try? JSONDecoder().decode(Snapshot.self, from: data)
    }

    static let sample = Snapshot(
        day: parser.string(from: .now), streak: 12, freezes: 1, lastCovered: parser.string(from: .now), level: 4, rank: "Mid-level Dev",
        doneToday: 2, open: 3,
        heat: (0..<140).map { Day(day: "\($0)", heat: [0, 1, 2, 1, 3, 4, 2][$0 % 7], frozen: false) },
        tasks: [
            Item(title: "Fix login redirect", priority: "high", boss: true),
            Item(title: "Review API changes", priority: "normal", boss: false),
            Item(title: "Write release notes", priority: "low", boss: false),
        ])
}

private let parser: DateFormatter = {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f
}()

private func daysBetween(_ from: String, _ to: Date) -> Int {
    guard let start = parser.date(from: from) else { return 0 }
    let cal = Calendar.current
    return cal.dateComponents([.day], from: cal.startOfDay(for: start), to: cal.startOfDay(for: to)).day ?? 0
}

struct Entry: TimelineEntry {
    let date: Date
    let data: Snapshot?

    var daysOld: Int { data.map { daysBetween($0.day, date) } ?? 0 }
    /// A finished task or a focus session both make today count.
    var activeToday: Bool { daysOld == 0 && data != nil && data?.lastCovered == data?.day }
    /// The app may not have been opened for days, so work out misses here.
    var streak: Int {
        guard let d = data, let last = d.lastCovered else { return data?.streak ?? 0 }
        let missed = max(0, daysBetween(last, date) - 1)
        return missed > d.freezes ? 0 : d.streak
    }
    /// Graph cells, oldest first, padded with empty days up to `date`.
    var heat: [Int] {
        let past = data?.heat.map { $0.frozen ? -1 : $0.heat } ?? []
        return past + Array(repeating: 0, count: min(140, max(0, daysOld)))
    }
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: .now, data: .sample) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(Entry(date: .now, data: context.isPreview ? (Snapshot.load() ?? .sample) : Snapshot.load()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let data = Snapshot.load()
        let midnight = Calendar.current.startOfDay(for: .now.addingTimeInterval(86_400))
        let entries = [Entry(date: .now, data: data), Entry(date: midnight, data: data)]
        completion(Timeline(entries: entries, policy: .after(.now.addingTimeInterval(1800))))
    }
}

private extension Color {
    static let card = Color(red: 0.984, green: 0.957, blue: 0.894)
    static let paper = Color(red: 0.169, green: 0.129, blue: 0.110)
    static let muted = Color(red: 0.420, green: 0.345, blue: 0.282)
    static let brick = Color(red: 0.761, green: 0.271, blue: 0.184)
    static let highlight = Color(red: 0.886, green: 0.635, blue: 0.184)
}

private func cellColor(_ heat: Int) -> Color {
    switch heat {
    case -1: return Color(red: 0.247, green: 0.498, blue: 0.565)
    case 1: return .brick.opacity(0.3)
    case 2: return .brick.opacity(0.5)
    case 3: return .brick.opacity(0.75)
    case 4: return .brick
    default: return Color(red: 0.925, green: 0.863, blue: 0.737)
    }
}

struct Graph: View {
    let heat: [Int]
    let weeks: Int
    var body: some View {
        let cells = Array(heat.suffix(weeks * 7))
        HStack(spacing: 2.5) {
            ForEach(0..<(cells.count / 7), id: \.self) { w in
                VStack(spacing: 2.5) {
                    ForEach(0..<7, id: \.self) { d in
                        RoundedRectangle(cornerRadius: 2).fill(cellColor(cells[w * 7 + d]))
                            .aspectRatio(1, contentMode: .fit)
                    }
                }
            }
        }
        .accessibilityLabel("Activity over the last \(weeks) weeks")
    }
}

struct StreakCount: View {
    let entry: Entry
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("\(entry.streak)")
                .font(.system(size: 44, weight: .bold))
                .foregroundStyle(entry.activeToday ? Color.brick : .paper)
                .minimumScaleFactor(0.5).lineLimit(1)
            Text("day streak").font(.system(size: 12, weight: .medium)).foregroundStyle(Color.muted)
        }
    }
}

struct TaskList: View {
    let entry: Entry
    let limit: Int
    var body: some View {
        let tasks = entry.data?.tasks ?? []
        VStack(alignment: .leading, spacing: 7) {
            if tasks.isEmpty {
                Text("All clear").font(.system(size: 13, weight: .semibold)).foregroundStyle(Color.paper)
                Text("Add a task in Streakd").font(.system(size: 12)).foregroundStyle(Color.muted)
            }
            ForEach(Array(tasks.prefix(limit).enumerated()), id: \.offset) { _, t in
                HStack(spacing: 7) {
                    RoundedRectangle(cornerRadius: 3)
                        .strokeBorder(t.boss ? Color.brick : t.priority == "high" ? .highlight : .muted, lineWidth: 1.5)
                        .frame(width: 11, height: 11)
                    Text(t.title).font(.system(size: 13, weight: .medium))
                        .foregroundStyle(Color.paper).lineLimit(1)
                }
            }
            let more = (entry.data?.open ?? 0) - min(limit, tasks.count)
            if more > 0 { Text("\(more) more").font(.system(size: 11)).foregroundStyle(Color.muted) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct WidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: Entry
    var body: some View {
        Group {
            switch family {
            case .systemSmall:
                VStack(alignment: .leading) {
                    StreakCount(entry: entry)
                    Spacer(minLength: 6)
                    Graph(heat: entry.heat, weeks: 11)
                }
            case .systemMedium:
                HStack(alignment: .top, spacing: 18) {
                    VStack(alignment: .leading) {
                        StreakCount(entry: entry)
                        Spacer(minLength: 6)
                        Graph(heat: entry.heat, weeks: 11)
                    }.frame(width: 128)
                    TaskList(entry: entry, limit: 4)
                }
            default:
                VStack(alignment: .leading, spacing: 16) {
                    HStack(alignment: .top) {
                        StreakCount(entry: entry)
                        Spacer()
                        VStack(alignment: .trailing, spacing: 2) {
                            Text(entry.data?.rank ?? "Intern").foregroundStyle(Color.paper)
                            Text("Level \(entry.data?.level ?? 1)").foregroundStyle(Color.muted)
                        }.font(.system(size: 12, weight: .medium))
                    }
                    Graph(heat: entry.heat, weeks: 20)
                    TaskList(entry: entry, limit: 5)
                    Spacer(minLength: 0)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .containerBackground(Color.card, for: .widget)
    }
}

@main
struct StreakdWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "dev.streakd.todo.widget", provider: Provider()) { WidgetView(entry: $0) }
            .configurationDisplayName("Streakd")
            .description("Your streak, activity graph and next tasks.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}
