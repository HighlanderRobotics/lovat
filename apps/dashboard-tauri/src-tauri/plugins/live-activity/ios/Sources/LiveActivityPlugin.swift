import Foundation
import Tauri
import UIKit

#if canImport(ActivityKit)
import ActivityKit
#endif

struct Status: Encodable {
  /// This device and OS can show Live Activities (iPhone, iOS 16.2+).
  var supported: Bool
  /// The user allows Live Activities for Lovat in Settings.
  var enabled: Bool
  var active: Bool
  /// The user swiped the activity away; it won't return until `stop` or a new team/event.
  var dismissed: Bool
}

struct SyncArgs: Decodable {
  var eventKey: String
  var teamNumber: Int
  var preview: Bool?
  /// JSON for `MatchActivityAttributes.ContentState`; null ends the activity.
  var state: String?
}

class LiveActivityPlugin: Plugin {
  @objc public func status(_ invoke: Invoke) throws {
    Task { @MainActor in
      invoke.resolve(await Self.coordinatorStatus())
    }
  }

  @objc public func sync(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(SyncArgs.self)
    Task { @MainActor in
      do {
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *) {
          invoke.resolve(try await MatchActivityCoordinator.shared.sync(args))
          return
        }
        #endif
        invoke.resolve(Self.unsupported)
      } catch {
        invoke.reject(error.localizedDescription)
      }
    }
  }

  @objc public func stop(_ invoke: Invoke) throws {
    Task { @MainActor in
      #if canImport(ActivityKit)
      if #available(iOS 16.2, *) {
        await MatchActivityCoordinator.shared.stop()
      }
      #endif
      invoke.resolve(await Self.coordinatorStatus())
    }
  }

  private static let unsupported = Status(
    supported: false, enabled: false, active: false, dismissed: false)

  @MainActor
  private static func coordinatorStatus() async -> Status {
    #if canImport(ActivityKit)
    if #available(iOS 16.2, *) {
      return MatchActivityCoordinator.shared.status()
    }
    #endif
    return unsupported
  }
}

#if canImport(ActivityKit)
/// Starts, updates and ends the one match tracker activity. Updates come from the
/// app while it runs; there is no background push delivery yet.
@available(iOS 16.2, *)
@MainActor
final class MatchActivityCoordinator {
  static let shared = MatchActivityCoordinator()
  private let dismissedKey = "lovat.liveActivity.dismissed"
  private var watchers: [String: Task<Void, Never>] = [:]

  /// Identifies the team/event whose activity the user swiped away.
  private var dismissedFor: String? {
    get { UserDefaults.standard.string(forKey: dismissedKey) }
    set { UserDefaults.standard.set(newValue, forKey: dismissedKey) }
  }

  private var live: [Activity<MatchActivityAttributes>] {
    Activity<MatchActivityAttributes>.activities.filter {
      $0.activityState == .active || $0.activityState == .stale
    }
  }

  func status() -> Status {
    Status(
      supported: UIDevice.current.userInterfaceIdiom == .phone,
      enabled: ActivityAuthorizationInfo().areActivitiesEnabled,
      active: !live.isEmpty,
      dismissed: dismissedFor != nil)
  }

  func sync(_ args: SyncArgs) async throws -> Status {
    let preview = args.preview ?? false
    let identity = "\(args.eventKey)#\(args.teamNumber)"
    guard let json = args.state, let data = json.data(using: .utf8) else {
      await endAll()
      return status()
    }
    let state = try JSONDecoder().decode(MatchActivityAttributes.ContentState.self, from: data)
    // Show stale state after five minutes without an update from the app.
    let content = ActivityContent(state: state, staleDate: Date().addingTimeInterval(300))
    let existing = live.first {
      $0.attributes.eventKey == args.eventKey && $0.attributes.teamNumber == args.teamNumber
        && $0.attributes.preview == preview
    }
    if let existing {
      await existing.update(content)
      watch(existing, identity: identity)
      return status()
    }
    // A swipe opts out for this team and event; a preview always shows.
    guard preview || dismissedFor != identity,
      ActivityAuthorizationInfo().areActivitiesEnabled,
      UIDevice.current.userInterfaceIdiom == .phone,
      UIApplication.shared.applicationState == .active
    else { return status() }
    if !preview { dismissedFor = nil }
    await endAll()
    let attributes = MatchActivityAttributes(
      eventKey: args.eventKey, teamNumber: args.teamNumber, preview: preview)
    let activity = try Activity.request(attributes: attributes, content: content, pushType: nil)
    watch(activity, identity: identity)
    return status()
  }

  func stop() async {
    dismissedFor = nil
    await endAll()
  }

  private func watch(_ activity: Activity<MatchActivityAttributes>, identity: String) {
    guard watchers[activity.id] == nil else { return }
    watchers[activity.id] = Task { [weak self] in
      var ended = false
      for await state in activity.activityStateUpdates {
        if state == .ended { ended = true }
        if state == .dismissed {
          // iOS also removes activities the app ended; only a swipe on a live one opts out.
          if !ended, !activity.attributes.preview { self?.dismissedFor = identity }
          break
        }
      }
      self?.watchers[activity.id] = nil
    }
  }

  private func endAll() async {
    for activity in Activity<MatchActivityAttributes>.activities {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
  }
}
#endif

@_cdecl("init_plugin_live_activity")
public func initPlugin() -> Plugin {
  return LiveActivityPlugin()
}
