// Shared by the Tauri plugin (which starts and updates the activity) and the
// LiveActivity widget extension (which draws it). ActivityKit matches the two by
// type name and Codable shape, so keep this one file the single definition.

#if canImport(ActivityKit)
import ActivityKit
import Foundation

@available(iOS 16.2, *)
public struct MatchActivityAttributes: ActivityAttributes {
  public struct Match: Codable, Hashable {
    /// Short label, e.g. `Q57`.
    public var label: String
    /// `red` or `blue`.
    public var alliance: String
    /// Alliance partners, excluding the followed team.
    public var partners: [Int]
    public var opponents: [Int]
    /// Scheduled start, seconds since 1970.
    public var startTime: Double?
  }

  public struct ContentState: Codable, Hashable {
    public var eventName: String
    /// The match on the field now, e.g. `Q55`.
    public var nowMatch: String?
    /// The followed team's next match; nil once its schedule is complete.
    public var next: Match?
    public var updatedAt: Double
  }

  public var eventKey: String
  public var teamNumber: Int
  public var preview: Bool
}
#endif
