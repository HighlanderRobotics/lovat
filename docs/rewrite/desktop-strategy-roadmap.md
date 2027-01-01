# Desktop strategy workstation: competitive feature research

Reviewed December 31, 2026 against the Lovat alpha desktop implementation
(`apps/dashboard/desktop`). This is a proposed roadmap, not a release promise.
Keep the existing Magnolia UI design, shared typed API client, event-scoped data,
and native desktop navigation. Mobile remains a separate application.

## What already exists

- Home, event match schedule, rankings (official/average score/record), team
  lookup, single-team metric histories and breakdowns, scouting coverage,
  individual reports/flags, team notes and pit/form responses.
- Strategy match plans/whiteboards, match predictor, alliance viewer, predicted
  qualification rankings, and RankSim with manual outcome overrides.
- Manual and weighted picklists and an explicitly fixture-gated live draft
  prototype. The proposed live draft is not already a production workflow.

Don't recreate these screens to add competitor parity. Extend them and keep
the analysis layer separate from UI, rather than duplicating fetching per chart.

## Prioritized list

Effort is relative: S = frontend using existing data, M = multiple UI/data
changes, L = new analysis, backend, domain contract or cross-team workflow.
Priority means value to a scouting/strategy lead, not commitment to ship.

| Priority | Feature | Inspiration | Extend / gap | Effort |
| --- | --- | --- | --- | --- |
| P0 | Team comparison: pin 2–4 robots, compare phase metrics, records, consistency, notes, photos, and individual match graphs | 1678 pp. 52–64; Match13 Showdown; 581 | Extend Team Lookup and rankings; no dedicated multi-team workspace | M |
| P0 | Configurable event metrics table: sortable numeric columns, column presets, pin teams, event ranks/percentiles, search, compact density, export | 1678; Match13; Statbotics | Existing rankings tabs and picklists are foundations; need consolidated metrics reads | M |
| P0 | Recent form toggle: all eligible matches vs last 4, sample counts, show raw and contextual averages separately | 1678 pp. 60–64; 5940 | Reuse scoped report histories; define chronological eligibility and missing values | M |
| P0 | Watch groups: color-coded teams, schedule highlighting, linked evidence and match videos | 1678 p. 69; Purple Alliance | Extend favorites and schedule; account/event-scoped groups initially | M |
| P0 | Rank impact: sort remaining matches by one-at-a-time projected seed swing for a selected team; show red/tie/blue cases | Match13 and Statbotics simulation; Purple Alliance | RankSim addition; deterministic sensitivity, not probabilities | S |
| P0 | Scouting validation queue: missing/duplicate coverage, report-vs-alliance-score discrepancies, severity and direct report links | 1678 pp. 89–94; 5940; 581 | Existing flags and coverage; start read-only, expand authority/audit later | M/L |
| P0 | Picklist comparison: three adjacent candidates, first/second/defensive criteria, tier bands, explicit DNP reasons and watch notes | 5940 pp. 27–37; 1678 pp. 97–101 | Extend weighted/manual picklists; don't require new scoring model for manual tags | M |
| P1 | Live draft: current captain/pick, available/selected/declined teams, separate pick-round criteria, undo, rank delta from saved pre-draft snapshot | 5940; 1678; 447/1720 | Existing fixture is a starting point; persist/sync with explicit operator roles later | M/L |
| P1 | Partner readiness briefing: latest failures/no-shows, pit and qualitative notes, autonomous plans, partner checklist, print/export | 581 Pitbull; 1678 SEALs; 5940 Partner Prep | Extend match plan/reports/forms; hide unavailable values and link evidence | M |
| P1 | Custom match plan: RP objectives, six-team roles, contingency plans, prior-match deadlines, finalized/confirmed status, debrief notes | 5940 pp. 39–44; 581 | Extend plans; no internal messaging or attendance system | M |
| P1 | Hypothetical 3v3 and alliance comparison: contributions by phase, complementary robot capabilities, scenario toggles | 1678 pp. 62–64; Match13 Hypothetical | Existing predictor/alliance viewer; side-by-side comparison and shared season model | M |
| P1 | Schedule strength: average partner and opponent ratings, tougher/easier match indicators | Match13; Purple Alliance | Requires well-defined season-normalized rating and event schedule; no unexplained SOS numbers | M |
| P1 | Reliability/context metrics: overall vs functioning-match scoring, availability, defense observed vs missing, counts of exclusions | 5940; 1678 | Report flags and reliability fields exist; formalize exclusion reason and denominator | M/L |
| P1 | Arbitrary metric scatterplot and multi-team trend views; selection drills into team/report | 1678; 581; Statbotics | Use same typed metric table, not an independent data fetcher | M |
| P1 | Qualitative tag search: filters (AND/OR), frequency and recency, jump to original match | 1678 pp. 53–57 | Reuse notes/reports, don't infer unobserved capability | M |
| P1 | Actual vs pre-match prediction history with error/residual analysis | Match13; Statbotics | Needs immutable prediction timestamp/snapshot; don't use hindsight estimates | L |
| P1 | Seed and captain/top-eight likelihood, distribution and percentiles | Match13; Statbotics; Purple Alliance | Extend RankSim once calibrated outcome/bonus probabilities and season tiebreakers exist | L |
| P2 | Autonomous/path playback, frequency-ranked paths, synchronized video and field heatmaps | 1678; ScoutingPASS | Requires valid field coordinates, event year and recording timestamps; integrate Auto Scout carefully | L |
| P2 | Partner picklist merge: side-by-side rankings, disagreement markers, separate permissions and explicit approvals | 5940 | Not automatic sharing of private notes; build on alliance membership | L |
| P2 | Pit scouting completion, map, technical photos, readiness and repair updates | 581; 1678 | Extend forms, only reliable event map if available | M/L |
| P2 | Season/district explorer: historical events, awards, playoff paths, point components, qualification cutoffs | TBA; Match13 | Link authoritative provider; separate official and projected values | M/L |
| P2 | Tournament schedule sandbox (paste/import roster, constrain matches per team, simulated standings) | Match13 Hypothetical | Separate from actual event data, seeds and games | L |
| P2 | Confidence-weighted collaborative reports: evidence comparison, sampled rescouts, discrepant reports, scout feedback | 1072 Purple Warehouse; 5940 | Preserve original observations, don't assign certainty from alliance totals alone | L |
| P2 | Prior-based ratings and rebuild-aware history; benchmark against simple model | 449 Prior Ridge; Match13 xP; Statbotics | Research only until replay/backtest metrics verify improvement | L |

## Recommended order

1. **Comparison and event table.** Build one reusable metric-column schema,
   with search/sort, scope, sample size, missing data and metric units. Use it
   across the event table, compare pane, and picklists. Respect all existing
   source-team permissions. Avoid tens of parallel per-team report requests.
2. **Validation and reliability.** Start with an event-wide read-only discrepancy
   view with official-result links and missing-report coverage. An alliance
   total matching FMS does not establish individual robot accuracy: two
   individual errors can cancel. Preserve the raw observation and show validated
   or corrected data separately, with audited lead-only edits. Don't flag scouts
   for incomplete public results or unobserved actions.
3. **Tournament-day decisions.** Add watch groups, picklist tiers and tri-sort,
   and partner briefings using the same metric schema. Keep the live draft
   consciously separate from real alliance roster until implemented and tested.
4. **Model improvements.** Calibrate probabilities and assess prediction
   accuracy on held-out event matches, including comparison with OPR, simple
   averages and external benchmarks. No assumptions about BIOCORE scoring
   before the official game data is available.

Desktop should combine the public-event analytics of Match13/TBA with private
robot-level scouting evidence from Lovat. The best competitive advantage is
actionable decisions backed by reliable reports, rather than duplicating every
public leaderboard or analytics chart.

## Primary sources

- [Match13 event](https://www.match13.com/event/2026mttd), [team history](https://www.match13.com/team/254?year=2026), [Showdown](https://www.match13.com/tools/showdown), [hypothetical](https://www.match13.com/tools/hypothetical), [district](https://www.match13.com/district/ca?year=2026), [xP methodology](https://www.match13.com/blog/xp-26).
- [The Blue Alliance, San Francisco District](https://www.thebluealliance.com/event/2026casnf): official rankings, results, awards, media, playoff alliances and district points.
- [Statbotics](https://github.com/avgupta456/statbotics): rating-based sortable data, visualizations, match and event predictions.
- [1678 2026 whitepaper](https://drive.google.com/file/d/1hhZVOEdRNCF3oYh1uQEQY3pWei5Criop/view), [team release](https://www.chiefdelphi.com/t/1678-citrus-circuits-2026-scouting-and-strategy-release/521537): comparison, tags, path overlays, validation and picklists. Their release also states the team's earlier complex predictor was not worth the engineering effort for 2026; a useful warning against complexity without measured benefit.
- [5940 2025 Cookbook](https://docs.google.com/document/d/18huhav5gS_oqeh6UDCMZ6rl0mssR_yKqCvNB3_Cicug/edit), [team release](https://www.chiefdelphi.com/t/the-cookbook-team-5940-2025-competition-documentation/505675), [reconciliation code](https://github.com/BREAD5940/TBA-Scouting-Validation): competition strategy process, tri-sort, role criteria, contextual metrics and validation.
- [581 2025 whitepaper](https://docs.google.com/document/d/1tca370aShN5FbVKH-V_MTsAkVPm1Q93MutfLUQA1C3E/edit), [team release](https://www.chiefdelphi.com/t/team-581-blazing-bulldogs-2025-offseason-releases/506361): pit readiness, sortable event tables, metric plots, discrepancy workflow.
- [447/1720](https://frc-scouting.com/): print-ready previews and round-specific draft criteria.
- [1072 Purple Warehouse](https://www.chiefdelphi.com/t/the-purple-warehouse-frc-s-largest-collaborative-scouting-app-and-analyzer/511198): collaborative report-quality feedback.
- [Purple Alliance](https://www.thepurplealliance.com/scout/): watchlists, schedule strength, readiness and seed probabilities.
- [ScoutingPASS](https://github.com/PWNAGERobotics/ScoutingPASS): QR, exports and location-based observations.
- [449 Prior Ridge](https://www.chiefdelphi.com/t/introducing-prior-ridge-regularization-for-frc-rating/519531): prior-regularized ratings and author-reported validation, not independently reproduced here.

## Implementation status (alpha workstation rollout)

The first implementation uses only verified existing API paths. It intentionally
does not turn missing values into plausible-looking analytics or treat local draft
controls as synchronized production state.

| Feature | Current implementation / remaining work |
| --- | --- |
| Comparison & event metrics | Team comparison with configurable columns, pin/sort/CSV, last-four vs overall qualification alliance scores, chart and scatterplot; authorized individual scouting aggregates. The qualification history is alliance score, not individual robot attribution. Individual scouting time series and per-column counts need a richer batched endpoint. |
| Watch groups & match planning | Event/account-scoped watch groups, schedule highlights/filter, printable local briefs, RP objectives, roles, contingencies and checklist, authorized prior-match notes and partner readiness. Synchronized group/brief editing and event-specific pit completion are not implied. |
| Validation | Lead-only coverage/discrepancy workspace; missing, multiple/repeated and flagged reports; scoped official score reconciliation for a selected 2026 match, plus searchable source evidence. Audited correction and independent validation/reliability models remain separate backend work. |
| Picklists | Tri-sort, local tiers/DNP reasons, role criteria presets, local live draft including current pick, undo, cross-off, baseline rank change and authorized picklist comparisons. Match-form ratings are event-verified, version/scale-specific read-only analysis; shared weights and partner sharing require additional server contracts. |
| Simulation | RankSim match sensitivity and focus-team win/tie/loss stress cases; schedule strength, roster sandbox and hypothetical alliance comparisons. Device-only, public-score OPR forecasts can be saved before confirmed future matches and evaluated against later official results; private Lovat model snapshots and calibrated probabilities remain separate. |
| Path analysis | Recorded autonomous route groups, reported frequency, discrete observation playback and mapped-zone heatmap; unknown locations remain unknown, no inferred video synchronization. |
| Event history | Existing stored official event rankings, awards, alliance selections and playoff results; TBA/Match13 links. District-point/cutoff predictions require an official points dataset and season-specific allocation rules. |
| Alternative robots | Event-scoped B/C build IDs, explicit provider remaps, isolated numeric report and analysis scope; see [offseason identities](offseason-robot-identities.md). |

Additional dependencies: calibrated joint win/bonus-RP distributions and official
tiebreaker definitions for probabilistic seed ranges; immutable source-authorized
scouting forecast snapshots for model accuracy; verified field/video alignment
for synchronized replay; explicit robot-build continuity for prior-based
ratings; event attribution for historical pit form responses; cross-workspace
permissions and durable audited changes for coordinated picklists/validation.

## Second alpha implementation pass

| Capability | Integrated scope |
| --- | --- |
| Individual trends / reliability | [Robot metric comparisons](desktop-robot-metrics.md) use one authorized batch, per-match values, last-four windows and eligible counts. Coverage and the observed immobile-role distribution are not a fabricated failure probability. |
| Review and correction | A lead can record audited, reasoned corrections and review dispositions on own-team 2026 reports with current selected-source checks. Captured observations remain immutable, and pending annotations do not alter analysis or automatically establish scout confidence. |
| Collaboration | [Shared strategy resources](../strategy-collaboration.md) persist event-scoped draft actions with revision checks, explicitly publish personal watch groups and briefs, and permit separately approved partner rank-order merges into the recipient's new list. Private notes and ratings are not shared automatically. |
| Forms / readiness | New form submissions retain a validated tournament. Event-scoped match and pit ratings/readiness use observed values and preserve missingness. Old pit responses without event attribution remain unknown. Custom rating weights are calculated on the server, but configurations stay local and cannot be published through clients whose legacy weighted-list contracts omit them. |
| Private forecasts | [Team forecast history](private-forecast-history.md) captures the first own-team scouting estimate before a confirmed future qualification; verified official timing and unchanged lineups gate error metrics. No revocable partner report enters the persistent estimate. |
| Seed distributions | [Rank distribution](rank-distribution.md) applies the supported 2026 ranking rules, reproducible sampled outcomes, held-out chronological validation against baselines and bounds for unresolved tiebreaks. Distributions are withheld without sufficient evidence. They do not predict actual captain selection decisions or claim cross-event calibration. |
| Historical districts | [District points](district-points.md) imports TBA's published points and advancement snapshots; missing snapshots do not become estimated cutoffs. Historical imports require the worker/backfill to run. |

Remaining real-world prerequisites: cross-season rating continuity needs verified
build/rebuild attribution and replay benchmarks; automatic video synchronization
needs an aligned per-match recording rather than the grouped representative path;
map-based pit scouting needs an authoritative venue map; shared custom-weight
lists need compatible clients and a versioned persisted contract. Audited review
annotations are not silent metric corrections or statistical confidence weights.
These are deliberate data and compatibility boundaries, not simulated production
capabilities. No 2027 scoring rules are inferred before official kickoff.
