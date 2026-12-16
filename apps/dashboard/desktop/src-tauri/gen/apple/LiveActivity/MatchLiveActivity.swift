import ActivityKit
import SwiftUI
import WidgetKit

// Visual language follows Lovat Collection's scouting Live Activity: black
// background, binoculars logo, white type and the Lovat purple keyline.
private let lovatPurple = Color(red: 53.0 / 255, green: 8.0 / 255, blue: 104.0 / 255)
private let redAlliance = Color(red: 0.78, green: 0.27, blue: 0.27)
private let blueAlliance = Color(red: 0.33, green: 0.42, blue: 0.85)

@main
struct DashboardLiveActivityBundle: WidgetBundle {
  var body: some Widget {
    MatchLiveActivity()
  }
}

struct MatchLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: MatchActivityAttributes.self) { context in
      MatchContents(context: context)
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
        .activityBackgroundTint(.black)
        .activitySystemActionForegroundColor(.white)
        .widgetURL(URL(string: "com.frc8033.lovatdashboard://home"))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.bottom) {
          MatchContents(context: context, compact: true)
        }
      } compactLeading: {
        Logo(size: 27)
          .accessibilityLabel("Lovat match tracker")
      } compactTrailing: {
        Text(context.isStale ? "…" : context.state.next?.label ?? "Done")
          .font(.system(size: 20, weight: .medium))
          .foregroundStyle(allianceColor(context.state.next))
          .lineLimit(1)
          .minimumScaleFactor(0.7)
          .monospacedDigit()
          .accessibilityLabel(
            context.state.next.map { "Next match \($0.label)" } ?? "No more matches")
      } minimal: {
        Logo(size: 27).padding(2)
      }
      .contentMargins(.bottom, 16, for: .expanded)
      .keylineTint(lovatPurple)
      .widgetURL(URL(string: "com.frc8033.lovatdashboard://home"))
    }
  }
}

private func allianceColor(_ match: MatchActivityAttributes.Match?) -> Color {
  switch match?.alliance {
  case "red": return redAlliance
  case "blue": return blueAlliance
  default: return .white
  }
}

private struct MatchContents: View {
  let context: ActivityViewContext<MatchActivityAttributes>
  /// The expanded Dynamic Island has less height than the Lock Screen.
  var compact = false

  var body: some View {
    let state = context.state
    VStack(alignment: .leading, spacing: compact ? 6 : 10) {
      if context.attributes.preview || context.isStale {
        Text(context.isStale ? "Open Lovat to refresh" : "Preview")
          .font(.caption2)
          .foregroundStyle(.secondary)
      }
      HStack(alignment: .center, spacing: 12) {
        Logo(size: compact ? 36 : 50).accessibilityHidden(true)
        Column(title: "Now", value: state.nowMatch ?? "—", compact: compact)
        Rectangle().fill(Color.white.opacity(0.25)).frame(width: 1, height: compact ? 32 : 40)
        VStack(alignment: .leading, spacing: compact ? 2 : 6) {
          Text("Next for \(String(context.attributes.teamNumber))")
            .font(.system(size: compact ? 13 : 14))
            .foregroundStyle(.secondary)
          if let next = state.next {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
              Text(next.label)
                .font(.system(size: compact ? 19 : 22, weight: .semibold))
                .foregroundStyle(allianceColor(next))
              if let start = next.startTime {
                Text(Date(timeIntervalSince1970: start), style: .time)
                  .font(.system(size: 15))
                  .foregroundStyle(.secondary)
                  .lineLimit(1)
                  .minimumScaleFactor(0.75)
              }
            }
          } else {
            Text("Schedule complete").font(.system(size: 17, weight: .medium))
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      if let next = state.next {
        AllianceRow(
          color: allianceColor(next),
          teams: [context.attributes.teamNumber] + next.partners,
          highlight: context.attributes.teamNumber,
          label: "With",
          compact: compact)
        AllianceRow(
          color: next.alliance == "red" ? blueAlliance : redAlliance,
          teams: next.opponents,
          highlight: nil,
          label: "Against",
          compact: compact)
      }
    }
    .foregroundStyle(.white)
    .monospacedDigit()
  }
}

private struct Column: View {
  let title: String
  let value: String
  var compact = false

  var body: some View {
    VStack(alignment: .leading, spacing: compact ? 2 : 6) {
      Text(title).font(.system(size: compact ? 13 : 14)).foregroundStyle(.secondary)
      Text(value).font(.system(size: compact ? 19 : 22, weight: .semibold))
    }
    .accessibilityElement(children: .combine)
  }
}

private struct AllianceRow: View {
  let color: Color
  let teams: [Int]
  let highlight: Int?
  let label: String
  var compact = false

  var body: some View {
    HStack(spacing: 0) {
      ForEach(teams, id: \.self) { team in
        Text(String(team))
          .font(.system(size: compact ? 13 : 15, weight: team == highlight ? .bold : .regular))
          .frame(maxWidth: .infinity)
      }
    }
    .padding(.vertical, compact ? 3 : 5)
    .background(color.opacity(0.55), in: RoundedRectangle(cornerRadius: 6))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(label) " + teams.map(String.init).joined(separator: ", "))
  }
}

private struct Logo: View {
  let size: CGFloat

  var body: some View {
    Image(size <= 27 ? "MatchBinoculars" : "MatchBinocularsExpanded")
      .resizable()
      .frame(width: size, height: size)
  }
}
