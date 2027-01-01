# Historical district points
The desktop Event history page shows points for the selected district event and the entire corresponding district season. It does not alter the active event or compute a new season's rules.

The worker uses The Blue Alliance API v3:
- `/event/{event_key}/district_points`: qualification, alliance selection, elimination, award, and total points. An event's calculated points do not necessarily count toward a team's season standings.
- `/district/{district_key}/rankings`: provider rank, published totals, event contributions, rookie/other bonuses and adjustments.
- `/district/{district_key}/advancement`: provider reported qualification flags, original/effective cutoff ranks, declines and CMP qualification method when available.

These are TBA snapshots, not independent certification by FIRST. Missing data is displayed as unavailable; no numeric cutoff, qualification, or season points are inferred. A false qualification flag does not establish that future qualification is impossible. The respective import timestamps are shown, not an inferred release time. No historical totals are recomputed and no 2027 rules assumed.

Worker scheduling: district points refresh every six hours for the active season and event points follow event roster cadence. Historical data is filled using the existing explicit worker backfill: `bun run backfill 2026 2026` from `apps/worker` (or the desired historical years). Run only in a configured environment after deploying the additive database migration. Requests use existing conditional fetch validators; failures leave the last committed snapshot intact; an explicit null is unavailable. A 404 is unavailable and not treated as zero or failure to qualify. Backfill availability depends on archival coverage of the provider.

The additive authenticated legacy read endpoint `GET /v1/manager/tournament/{tournament}/districtpoints` returns a selected event and its district snapshot; list-catalog requests omit large point snapshots. No scouting report/access scope changes.

Provider schema: https://github.com/the-blue-alliance/the-blue-alliance/blob/main/src/backend/web/static/swagger/api_v3.json
