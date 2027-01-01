# Desktop: robot-match comparison metrics

The Strategy → Team comparison workspace keeps official alliance outcomes and
individual scouted robot estimates distinct. The latter are available for the
2026 game pack, using the existing JWT-authenticated `POST /v3/analysis`
operation with `gameVersion: 1`, `timeline: true`, and an exact
`sources.tournamentKeys: [selectedEvent]` restriction.

## Scope and cost

- Requests contain at most 100 event-local participant numbers and 12 unique
  visible metrics. The existing API requires a verified team for v3, checks
  the active team context, intersects the event with the user's tournament
  rules, preserves their source-team rules, and applies the scoped repository's
  training, practice, event/season, and reliability restrictions.
- Use the **Load selected scout metrics** control. Choosing a team for the
  chart or changing columns does not start per-team queries. When a large
  event exceeds the scoped repository's analysis budget, choose **Only
  compared teams** and load again (at most five teams). Other teams' scout
  cells remain unavailable rather than fabricated.
- By default, verified and unverified accepted reports contribute. The
  verified-only option explicitly narrows this selection; values disappear
  until the new scope is loaded. Report provenance and personal notes aren't
  requested. A failed or incomplete response is not zero coverage.

## Interpretation

- Join returned observations against the exact completed qualification
  station key, e.g. `2026casnf_qm7_0`, and that station's event-local
  participant identity. This preserves distinct verified B/C robot aliases
  (even if the numeric participant is reused in another event). A different
  event, wrong station/team, practice, playoffs, upcoming match, duplicate
  ambiguous response, or a metric with no known sample cannot contribute.
- One known per-match metric value is one observed robot-match, after the
  existing analysis engine combines reports. Zero is a valid observation,
  not missing. A dash means unknown. For all selected robot metrics the
  table and exported CSV show known sample and eligible completed-match
  denominators. For each numeric metric, overall is the arithmetic mean of
  known qualification observations, and Last 4 is restricted to the latest
  four completed appearances (or fewer). Missing matches take up their
  original positions, so they don't artificially pull older matches into
  the recent window. Change is withheld when any recent value is missing.
  This is a descriptive qualification comparison, not the general team's
  recency-weighted cross-event prediction score.
- Select an already-loaded metric in **Comparison trend metric** to update
  the team summaries and multiteam chart. Trend x-axis is each team's
  qualification appearance ordinal, not absolute event match number. Scatter
  axes can mix explicit official and robot metric columns, but only teams
  with both values are plotted.
- **Scored-report coverage** is known raw-score robot-match observations /
  eligible qualification appearances, *not* a count of individual reports.
  An actual accepted zero-score observation counts for coverage.
- **Observed immobile role (%)** is the arithmetic mean of per-robot-match
  report proportions tagged IMMOBILE. Entirely empty role distributions
  are unknown. This is a scout-observed role, not a malfunction rate,
  probability of a functioning robot, or measured defensive effectiveness.
  The analysis data doesn't establish these quantities, and no such
  probabilities are manufactured.

## Tests

The API adapter tests use mocked transport data (no live account or report
content). They verify the exact scope and game version, bounded request,
verified-only option, accepted zero, missing/invalid/duplicate observations,
unknown event/metric/season, unexpected partial response and B/C identities.
The comparison model tests cover completed qualification alignment, sample
counts, arithmetic means, recent-window completeness, scatter/trend null
gaps and CSV export.
