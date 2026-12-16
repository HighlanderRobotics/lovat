# Magnolia UI and reusable design rules

## One design system

Use the published Svelte v2 entry point, `@highlanderrobotics/magnolia-svelte/v2`, inside `MagnoliaUIRoot`. Pin a reviewed version and its lockfile; do not mix v1 root imports with v2 controls in new pages. The current [Magnolia README](https://github.com/HighlanderRobotics/magnolia-ui/blob/main/README.md) documents version `2.0.0`, Svelte 5, Roboto 400/500 and Roboto Mono 400. Recheck compatibility when implementing rather than incidentally upgrading this documentation branch.

Magnolia owns semantic colors, spacing, typography, densities and accessible generic controls. Lovat owns composition: `TeamIdentity`, `MatchCard`, `AllianceScore`, `MetricTile`, `SourceScopeSummary`, `DataFreshness`, `SaveStatus`, `ResourcePage`, `FormQuestionRenderer`, `EmptyState`, `ConflictNotice` and `DestructiveActionDialog`. Create these once and use them across features. Do not introduce parallel buttons or page-specific copies of the same overlay.

## Token policy

Use generated semantic CSS custom properties. The source is Magnolia's v2 Figma snapshot and generated outputs, not manually copied hexadecimal values. These examples identify existing roles; values are informational and remain library-owned. [Magnolia v2 source](https://github.com/HighlanderRobotics/magnolia-ui/blob/main/docs/magnolia-v2.md), [generated v2 CSS](https://github.com/HighlanderRobotics/magnolia-ui/blob/main/packages/tokens/v2/tokens.css)

| Meaning | Token/example in current dark theme | Application rule |
| --- | --- | --- |
| Canvas/base/raised | `--mg-v2-color-bg-canvas` / `-bg-base` / `-bg-raised` (`#171717`, `#1f1f1f`, `#262626`) | Select by hierarchy, not by whichever color looks close |
| Main/secondary text | `--mg-v2-color-fg-primary`, `--mg-v2-color-fg-secondary` | Preserve role across light/dark themes |
| Accent action | `--mg-v2-color-bg-accent-strong`, `--mg-v2-color-fg-on-accent` | Use the paired foreground and background |
| Focus | `--mg-v2-color-border-focus` | Focus is distinct from selected tab and hover |
| Status | `--mg-v2-color-fg-danger`, `-fg-success`, `-fg-warning`, `-fg-info` | Include label/icon; never color alone |
| Spacing | `--mg-v2-space-1` through `-space-16` | Use 4/8/12/16/24/32 px rhythm; use 2 px token for optical gaps only |
| Shape | `--mg-v2-radius-sm/md/lg/xl/full` | Existing 4/8/12/16 px and pill roles, chosen by component |
| Density | `--mg-v2-size-control`, `-size-hit-min`, `-pad-card` | Comfortable mobile; do not adopt compact hit areas on phones |

Fonts are bundled/self-hosted; no runtime font CDN dependency. Dark is the current design baseline. Maintain semantic light-theme compatibility, but do not call unreviewed light screenshots complete. Follow the system reduced-motion setting regardless of theme.

Application-only tokens live in one `shared/ui/tokens.css` or typed theme module with names documenting meaning. Examples: dock safe-area spacing, field overlay colors and season alliance colors. Do not override generic Magnolia internals globally to solve one feature. A new reusable component or token belongs upstream in Magnolia if it serves multiple products; domain-specific additions stay in Lovat.

## Reusable patterns and contracts

| Pattern | Required input | Shared behavior |
| --- | --- | --- |
| `ResourcePage` | Title, parent route, resource state, optional actions | Safe areas, header, content width, error/empty handling, focus restoration |
| `TeamIdentity` | Stable team ID, number, name, optional image, destination | Missing-image fallback, name truncation with accessible full name, consistent hit area |
| `MatchCard` | Match identity/status, two alliances, selected team, official/predicted result, RP metadata | Correct team emphasis, separate results and prediction, no RP where inapplicable |
| `MetricTile` | Label, nullable value, unit, aggregation, source, sample count, detail destination | Null placeholder, precision, provenance and drilldown semantics |
| `SaveStatus` | `clean/local/pending/saving/synced/conflict/error` | Text/semantic announcement; retry only when meaningful |
| `SourceScopeSummary` | Event/season/build/source IDs with authorized labels | Compact summary, consistent filter semantics and missing source state |
| `ListSelection` | Stable selected IDs, visible IDs, permitted actions | Count, select/clear visible, keyboard and screen reader state; never selection by row index |
| `FormQuestionRenderer` | Immutable definition version, answer value, readonly/edit mode | Five designed question types and shared validation; no arbitrary component plugins |
| `ChartFrame` | Series, unit, scope, source, sample/coverage, selection handler | Touch tooltip, accessible summary/table, empty/partial state, no misleading scale |
| `ConfirmationDialog` | Consequence, action label, destructive flag, affected count | Focus trap, safe default, return focus, duplicate-submit guard |

Use Magnolia's existing controls where their documented contract fits. If an overlay/slider/table variant needed by Figma is absent in the pinned release, create one thin accessible adapter and track the library gap. Do not assume an unverified export name exists. UI APIs must remain independent of the HTTP DTO shape so layout changes do not force endpoint renaming.

## Data and copy rules

- Format numeric values centrally with units and season-defined precision. Never append a unit already included in the formatted value.
- Use an em dash for unavailable scalar values with an accessible “Not available” label. Zero renders as zero. Empty lists explain whether there is no data, no match for filters, or no downloaded data.
- Use “Score” for a picklist's weighted score; it is not official match points. Distinguish raw Lovat points, adjusted Lovat points, OPR, EPA and predicted scores.
- Relative time is supplemented by an exact timestamp in details/accessibility. Device timezone formats display; APIs use UTC.
- Selected team emphasis, alliance color, winner weight and status labels each have separate meaning. Never use the winning style to imply a predicted winner is final.
- Error copy states what failed and what the user can do. Keep drafts on failure. Avoid raw stack traces, provider errors and jargon such as database revision in ordinary notices.
- Write explicit action labels: “Delete form”, “Revoke 2 keys”, “Reset to weighted mode”. Placeholder “Button”, repeated sample event names and copied personal identities in Figma must be replaced.

## Design adaptation

Build semantic components with intrinsic layout, flexible names and content-based heights. Avoid reproducing a full phone screen as absolute-positioned coordinates. A 393 px reference width is an inspection baseline, not a hard application width. Larger screens can later place these same components into master/detail and multi-column arrangements without changing stores or data contracts.

Visual QA compares the actual page and meaningful variants to the listed current frames. A visual difference that fixes text scaling, touch size, clipping or missing save status should be recorded and reviewed, not suppressed to match a defective placeholder exactly.

## Reusable current Scouting and Strategy patterns

Use a single CoverageGrid, ShiftEditor and ScouterPicker for built-in scouting and form assignment managers, with resource-specific data adapters and permission policies. Use one team-slot picker, compact team/role card, metric row, prediction strip, rankings row and cancellable query-state abstraction for scheduled Match Detail, Match Strategy, hypothetical Predictor and Alliance Viewer. Slots expose an accessible name, replace/clear action and distinct missing/selected/unavailable states. Six-slot coverage status uses icons and accessible text, not alliance color alone. Keep sticky Save/manage actions above the dock and keyboard without covering the final row. Preserve existing tokens/spacing and native reduced-motion behavior; no new design-system fork.
