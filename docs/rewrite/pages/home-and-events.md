# Home and event pages

Status: proposed implementation specification, grounded in the current Magnolia v2 mobile designs. This document covers Home, the designed search entry, Match Schedule, Rankings, and Alliances. It does not add an event browser, event detail page or elimination bracket. Scouting assignments are specified separately in [Scouting](scouting.md).

## Design evidence and boundaries

All frame links refer to the [Lovat 2027 Figma file](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027). Labels are descriptive; the frame content determines scope when a historical frame name is inaccurate.

| Page or state | Current frame | Required interpretation |
| --- | --- | --- |
| Home | [5494:9404](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5494-9404) | Active event, now playing, next match for the user's competition team, leading teams |
| Search entry | [5639:5229](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5639-5229) | Focused search field; no approved separate results page |
| Schedule and team filter | [5550:2991](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5550-2991), [5550:5053](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5550-5053) | Shared match rows and selected-team treatment |
| Schedule empty states | [5836:5919](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5836-5919), [5836:6344](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5836-6344) | Schedule not published and filters with no matches are different states |
| Rankings and variants | [5550:5869](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5550-5869), [5565:3272](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5565-3272), [5564:3066](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5564-3066), [5569:3677](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5569-3677), [5569:3727](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5569-3727), [5569:3777](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5569-3777) | Official rank, average score, and record presentations |
| Alliances | [5578:6056](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5578-6056), [5638:4760](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5638-4760) | Alliance list; the latter frame's bracket label does not establish a bracket design |
| Alliance selection states | [5638:4861](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5638-4861), [5639:4980](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5639-4980), [5639:5048](https://www.figma.com/design/aFsGTC9XlSZIO6HEQA1Zyz/Lovat-2027?node-id=5639-5048) | Unknown selection time, known selection time, and selection underway |

The older event browser `5494:7195` and event detail `5494:6517` are reference material, not implementation requirements. The Scouting navigation item now opens the designed [Scouting](scouting.md) tabs; it does not authorize new Collection or report capture/import work.

## Shared event behavior

The active event is an application context, stored separately from the authenticated workspace. A workspace may scout a competition team at an event; none of those identities is interchangeable. Pages receive an opaque `eventId`, display the event's name and local time zone, and resolve permissions using the session's workspace and authorized report sources.

Use a single `MatchCard`, `TeamIdentity`, `EventHeader`, `SegmentedControl`, `FilterChip`, `EmptyState`, `FreshnessStatus`, and `AsyncContent` implementation in Magnolia. Match cards must have the same station order, result formatting, team focus underline, winner emphasis, RP behavior, and missing-score treatment on Home, Schedule, Team Lookup, and Picklists. Card variants expose explicit properties rather than duplicate markup.

Read the local projection immediately, then revalidate. An offline view displays its last successful update without changing recorded results into predictions. An unavailable source is not an empty event. Retain usable data during refresh failures and show a quiet retry affordance. A cold offline page without cached content uses the shared unavailable state. Pull to refresh changes freshness, never the user's event or filters.

Event results are versioned snapshots. The client must apply an updated snapshot atomically so a match cannot temporarily show a new winning alliance with old scores. A revision change invalidates dependent Home, Schedule, Rankings, Alliances, Team Matches, and Match Detail projections as applicable. Direct provider requests do not belong in page components.

## Home

**Route:** `/dashboard`; event identity comes from active context. **Purpose:** answer “what is happening, when do we play next, and which teams should I inspect?”

### Content and flow

1. Show the designed Lovat header, current event, search affordance, and account/settings entry. Preserve the designed bottom navigation. The navigation contract must not expose a newly invented destination to fill a gap in this specification.
2. Render the Matches section with the current or latest relevant match and the next unplayed match involving the workspace's selected competition team. Distinguish `Now playing`, `Up next`, and a posted result; do not label a predicted start as an observed live match.
3. Render the Teams section from the event's official ranking projection. Preserve displayed RP and qualification match counts. Selecting a team opens [Team Lookup](team-lookup.md) scoped to that event. Selecting a match opens [Match Detail](matches-and-reports.md).
4. Section navigation opens the existing Schedule or Rankings page. Returning restores Home's scroll position. Switching the active event refreshes all event sections together; a slow response for the previous event must never overwrite the new one.

If there is no upcoming match for the selected team, use an explicit completed/no-upcoming state rather than repeating its previous match. If rankings are not published, keep the Teams section's empty treatment; a locally sorted unofficial list must not be labeled official rankings. A missing team association does not choose team 8033 by default: that number in Figma is sample content.

### Search entry boundary

The approved search frame specifies focus, text input, cancellation, and preservation of Home beneath the search state. Implement clear/cancel, keyboard dismissal, accessible naming, and restoring the prior scroll position. Retain text through an incidental rebuild, and clear it when the user intentionally exits search. The [existing rewrite feature guide](https://github.com/HighlanderRobotics/lovat/blob/theodoreei/dashboard-tauri-svelte/apps/dashboard-tauri/FEATURE_STRUCTURE.md) also establishes local search suggestions. Proposed interaction detail: reuse `TeamRow` in a suggestions surface within Home, backed by the complete authorized event roster, and open the existing Team Lookup on selection. This is not a separate results page.

Match exact team number first, then number prefix and normalized case-insensitive name. Do not treat the four leading teams as the whole search directory. Load missing roster pages before claiming no matches; when offline with an incomplete directory, explain the limitation instead of returning a false definitive empty state. A complete cached roster supports local search without network access. Do not send search text to analytics or third parties. A global team search or event browser remains outside these designs.

### Implementation and API

`events.home` provides one initial screen projection; the client does not make six sequential calls to assemble two match cards and leading teams. Fetch only after active context is available. A local repository exposes the same typed model for remote and persisted results, with separate freshness metadata. The repository never embeds HTTP logic in Magnolia components.

| Operation | Endpoint | Use |
| --- | --- | --- |
| `events.home` | `GET /v2/app/events/{eventId}/home` | Event header, now-playing state, next team match, leading ranked teams |
| `events.teams` | `GET /v2/app/events/{eventId}/teams` | Complete event roster for local suggestions and team filter controls |
| `events.matches` | `GET /v2/app/events/{eventId}/matches` | Enter Schedule or refresh its cached list |
| `events.rankings` | `GET /v2/app/events/{eventId}/rankings` | Enter full Rankings |

Contracts and cache rules are in [Events API](../api/events.md). Home has no mutation endpoint.

## Match Schedule

**Route:** `/dashboard/events/:eventId/matches`. Enter from Home or an existing event navigation control. The initial position may target the next relevant match, but subsequent visits restore user scroll unless the user explicitly chooses the current-match action.

Use the designed team filter and competition-level controls. A team filter operates on match participation, not report authorship. Clearing filters restores the original result set. Filters live in navigation state and the query key; browser back and mobile back must produce the same effective list. A filter update cancels or ignores the previous in-flight request.

Each card distinguishes planned participants, actual scores, published results, and report coverage. A completed match with no scouting reports is still a completed match. A report arriving before official results does not make a match officially final. Qualification RP appears only when known and supported by the season's official scoring configuration; playoff cards do not inherit qualification RP. Surrogate and disqualification information remains explicit in the underlying model and detail view.

Full-event schedule lists may show known session gaps. Worker-inferred breaks carry an inference marker and are not equivalent to published event agenda items. Do not insert these separators in a single team's match history. Display time in the event's time zone, with “time unavailable” for null values. Predicted times must be identified as estimates.

Pagination must retain a stable ordering by official display order and ID. Virtualized row keys use match ID, never list position. Accessibility exposes the match label, status, alliances, score, and the fact that selecting the row opens details; team links must remain separately operable without duplicate navigation.

**States:** schedule unpublished; no matches for current filters; partially published schedule; initial load; refreshing cached list; offline cached list; inaccessible event; request failure. The two designed empty frames must not be collapsed into one message. The filtered empty state offers clearing filters; unpublished schedule offers refresh without implying a filter problem.

**APIs:** `events.matches`, with `teamId`, `level`, `cursor`, and `limit`; `events.teams` supplies reusable team filter options. Details: [Events API](../api/events.md#event-match-list). One source-scope-aware list call includes accessible coverage summaries; it must not issue a report-count request per card. The visible `Add tag…` placeholder does not authorize a persistent tagging system; additional filter choices require an explicit definition.

## Rankings

**Route:** `/dashboard/events/:eventId/rankings`. Render the designed segmented views for official rank, average score, and record. Keep event selection and scroll behavior consistent with Schedule.

Official rank preserves the provider's rank and ranking criteria. Average score is the mean **official alliance score in the team's eligible played matches**, unless the product explicitly labels a different metric. It must not appear as that robot's personal contribution. Record displays wins, losses, and ties from the same included match set. The server supplies a definition label, eligibility rules, sample size, and update time for computed views. The release must agree those rules against verified historical fixtures before accepting the label “average score.”

Ties do not acquire arbitrary ordinal ranks. Derived rankings use competition ranking, such as 1, 2, 2, 4, and a stable team-number order within a tie. Missing values sort after available values and remain missing. A zero score is valid data; an unplayed match is not a zero. Displayed RP totals and qualification match counts come from the official ranking payload where available, not reconstructed from unrelated local report counts.

Tap a row to open Team Lookup with the current event. The selected ranking mode survives returning from that team. Show the appropriate empty state if official rankings have not been published, even if a derived view has enough data. Each mode can have a different availability status.

**API:** `events.rankings` with `mode=official|average_score|record`. The response supplies one ordered mode at a time, cursors tied to its revision, and definitions sufficient to explain values. Do not download reports to sort rankings on the UI thread.

## Alliances

**Route:** `/dashboard/events/:eventId/alliances`. Render the designed list and selection-state variants. Enter from the existing event navigation; team identities open Team Lookup in the same event scope.

Before selection, show the known scheduled time in the event's zone or the explicit unknown-time copy. During selection, display only confirmed captains/members and empty slots. After publication, display ordered alliance membership and any declared backup/replacement. Preserve a member's slot and role; a missing third member is not team zero. Updating selection must not reorder focused rows while assistive technology is reading them.

Alliance selection state is server-provided from imported evidence. The client must not infer “selection completed” merely because eight captains exist. Likewise, completed alliance selection does not mean playoffs have finished. If event configuration does not support alliances, report `not_applicable` without showing a permanent loading spinner.

The frame labeled as bracket-in-progress still presents an alliance view. This release includes status copy and alliance lists; it does not introduce a bracket, match prediction page, or alliance editing tool.

**API:** `events.alliances`; read only. A single response includes selection status, optional scheduled time, ordered alliances, and publication/freshness metadata. Incomplete selection is a successful partial response, not an error.

## Motion, instrumentation, and acceptance

Use shared navigation transitions, short opacity transitions for refresh status, and the common pressed state on cards. Ranking mode changes may animate the selected indicator; avoid animated resorting that makes team rows hard to follow. Alliance updates must not pulse indefinitely. Respect reduced motion and never animate scores through fictitious intermediate values. Initial skeletons match the final layout and stop once usable cached content is present.

PostHog events: `home_viewed`, `home_search_opened`, `schedule_viewed`, `schedule_filter_changed`, `rankings_mode_changed`, `alliances_viewed`, `event_team_opened`, and `event_match_opened`. Shared properties are page, navigation source, data state, connectivity class, and timing bucket. Do not send search text, report content, source workspace lists, or raw identities. Report page impressions once per navigation, not every revalidation or recomposition.

| Acceptance ID | Required evidence |
| --- | --- |
| `HOME-01` | Home's now-playing and next-team cards are correct for final, predicted, unknown-time, no-next-match, and no-team-association fixtures. |
| `HOME-02` | Switching event during an in-flight request cannot show content from the previous event. Cached Home opens without network access. |
| `HOME-03` | Search entry matches its frame; suggestions reuse TeamRow and the complete roster; incomplete offline search cannot claim definitive no results; no separate result page or raw search analytics is introduced. |
| `SCHEDULE-01` | Filter/back/scroll restoration works; unpublished and filtered-empty designs are distinct; every row opens the correct opaque match ID. |
| `SCHEDULE-02` | Qualification RP, playoff omission, missing score, tie, surrogate, disqualification, and report-coverage semantics have contract fixtures. |
| `RANK-01` | Official and derived rankings use their documented population, denominator, tie policy, and missing-value rules. |
| `ALLIANCE-01` | Unknown-time, known-time, partial, final, and not-applicable states render without invented membership or bracket UI. |
| `EVENT-ACCESS-01` | Restricted report sources cannot affect counts or reveal source identities; accessibility and reduced-motion checks pass at phone widths and large text. |

The fixtures should exercise the current imported event model documented in [the Prisma schema](../../../packages/db/prisma/schema.prisma), while the new resource contract deliberately avoids exposing its database keys as public IDs.
