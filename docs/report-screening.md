# Screening scout reports

Keep genuine low-output performances in the data. A robot may be defending,
immobile, feeding, or waiting for a scoring window. An empty timeline, zero
points, a strong team performing poorly, an OCR discrepancy, and a prediction
miss cannot individually establish a bad report.

## At an event

1. During submission, Collection, Dashboard and finalized competition drafts
   run the same system checks. Scheduled practice and training are outside this
   procedure. Existing submission validation still runs first.
2. After results arrive, the match worker checks unverified competition reports
   on both fresh imports and cached responses. A state check on write protects
   human decisions. Newly flagged reports invalidate registered analysis caches.
3. After every few matches, a scouting lead on a verified team can request
   `GET /v1/manager/scoutreports/screening/{tournamentKey}`. This read-only
   endpoint returns the lead's own visible candidates with report UUID,
   robot, match, current reliability, recommendation and reason codes.
   It respects team and tournament source rules. It does not include other
   teams' identities, scouter names, notes or peer timelines.
4. Open a candidate through `GET /v1/manager/scoutreports/{uuid}`. Confirm
   the event, match, side and robot first. Inspect the timeline for a late
   start, forgotten stop, wrong units or repeated taps. Compare the relevant
   interval with video, official corrections, available notes and permitted
   independent reports. Check for defense, breaks, outages and role changes.
   Treat OCR as supporting evidence and verify close calls on video.
5. For a confirmed problem, use the existing personal flag action
   `POST /v1/manager/scoutreports/setflag/{report}?flag=true`. To withdraw
   a vote use `flag=false`. Each user has one vote. Three distinct votes put
   an ordinary report in `FLAGGED`. Dropping below three returns that report
   to `UNVERIFIED`. A suggestion never supplies votes. Leave ambiguous cases
   alone. If a system flag is wrong, record the evidence for an authorized
   reliability correction. Removing a vote cannot reverse a system flag.

## Decision rules

| Reason | Decision | Evidence |
| --- | --- | --- |
| INVALID_CLOCK | System | Negative or non-finite elapsed time |
| CLOCK_OVERRUN | System | Last event beyond 125% of a configured full match |
| SEASON_POINT_LIMIT | System | 2026 total including climbs exceeds 800 |
| ABOVE_ALLIANCE_SCORE | System | 2026 scoring quantity exceeds the robot's own completed, nonnegative official alliance score |
| EXISTING_SYSTEM_FLAG | Preserve | System flag remains but the current inputs no longer reproduce it |
| CHECK_CLOCK | Review | Last event beyond 110% and at most 125% |
| SILENT_WITH_ACTIVE_PEERS | Review | Zero events after time zero and independent witnesses agree on positive activity |
| ACTIVITY_DISAGREEMENT or POINT_DISAGREEMENT | Review | Activity or points below one third or above three times the peer median |

System results take precedence. Only `UNVERIFIED` can become
`FLAGGED_SYSTEM` automatically. The GET endpoint recomputes reasons, so a
SYSTEM recommendation can precede worker processing. It cannot change a row.
A system flag persists across score revisions. The existing analysis filters
admit only nontraining `VERIFIED` and `UNVERIFIED` reports. User flags,
`BAD_REPORT` and system flags remain excluded. No new database state is needed.

For each exact team-match slot, use eligible unverified reports and verified
reports. Exclude the subject's entire source team. For each metric separately,
take one median per remaining source team. Require at least two other teams,
a positive median across teams and every source median within 25% of it.
Two uploads from one team count once. A lead with only one team visible gets
clock and system checks only. Source teams may share a feed, so agreement
is evidence for review. It cannot establish correctness.

## Adapting to another season

The shared policy lives in `packages/db/src/report-screening.ts`. Unknown
games get the invalid-clock and peer checks. Time must use elapsed seconds.
Use a common event vocabulary and comparable point units across sources.
The current elapsed windows are 153 seconds for 2025 and 163 for 2026.
Before adding a season, confirm time units and transitions on real timelines.
Register a point ceiling only with measured support. Map bonuses and score
quantities in both the submission and database adapters. Enable alliance
comparison only if the metric is bounded by the official score. In 2026
it uses STOP_SCORING quantity with event points as a null fallback and
excludes climbs and feeding. Estimates of attempts or inactive scoring
can exceed official totals, so review small excesses carefully.

Before rollout, have two reviewers independently label a random sample from
each reason and a random sample of unflagged reports across several events.
Include low-output roles, high-volume scorers and sparse coverage. Resolve
disagreements on video and keep uncertain cases separate. Measure confirmed
errors per reviewed candidate and missed errors in the control sample.
Weight by sampling fraction for overall estimates. Tune thresholds on early
events and freeze them before checking another event. Downgrade rules with
unacceptable false exclusions to advisory. Record the season policy and
reviewer decisions outside the prediction inputs.

## Reproduce the historical screen

Use only authorized local legacy backups without training or reliability
columns. These extracts assume every row is unverified and compare all source
teams available in a backup. For newer schemas use the live scoped procedure.
Run from the repository root after building the shared package. Keep temporary
files private and outside version control. Use one independently sorted file
per backup. The optional case path must be new.

```sh
umask 077
audit=$(mktemp -d)
psql -Xq -v ON_ERROR_STOP=1 -d "$LEGACY_DB" -f packages/db/tools/screening-snapshot.sql > "$audit/reports.jsonl"
SCREENING_CASES="$audit/cases.jsonl" node packages/db/tools/audit-reports.mjs "$TBA_FOLDER" "$audit/reports.jsonl" > "$audit/summary.json"
```

The cache uses one TBA match array per event in `<event>.json`. A qualifying
match requires matching event, match number, team, actual time and a recorded
score. Missing cache files and elimination matches skip the official comparison.
The live worker uses the canonical match and alliance links for both stages.
Case numbers are local to a snapshot and cannot be used to edit live reports.
Reason counts overlap. The system, review and clear buckets are mutually exclusive.
These are workload estimates until independently labeled.
