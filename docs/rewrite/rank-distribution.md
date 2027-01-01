# RankSim: official-results seed distribution

Desktop RankSim includes an explicitly opt-in **Seed distribution** panel. This
model is supported for 2026 REBUILT, not unreleased 2027 game rules. It reads the
fresh authenticated official qualification schedule and the existing RankSim
official result fields, fails closed on mismatched timing/lineups/scores, and
does not retain private scouting data.

The baseline estimates each alliance's points using ridge-regularized OPR,
shrunk toward the event's observed contribution mean. Each team must have at
least two eligible official appearances. No evidence is carried over by global
team number: B/C substitutions and rebuilds at another event need not represent
the same physical robot. The model does not currently have reliable
cross-event, cross-season, or within-event rebuild timestamps.

The historical replay is rolling-origin: for each completed qualification,
only results posted strictly before that qualification's actual start enter the
fit. The chronological first 70% supplies paired red/blue residuals and known
official bonus RP counts; the final 30% is an untouched residual holdout (earlier
holdout results may inform later OPR fits after posting). At least 12 eligible
forecast residuals in each segment are required. Disqualified/mismatched
score-outcome matches are excluded from model fitting. Brier score for the
three outcomes is compared with calibration frequencies; alliance score MAE
is compared with rolling event-average scoring, and bonus MAE is disclosed.
The probability UI is withheld unless both predictive scores improve. Finished
events can run the same historical validation without invented final seeds.

The upcoming schedule is evaluated with 2,000 reproducible paired empirical
residual draws per match (proximity-weighted by nearest observed predicted
scores). The actual official bonus RP count is sampled, not inferred from
total points; red/blue residuals retain within-match dependence. Official
2026 win/tie points are 3/1 plus up to three bonuses, per
[FIRST's 2026 REBUILT scoring sheet](https://www.firstinspires.org/hubfs/web/volunteer/frc/2026-rebuilt-cheat-sheet.pdf).
Played actual results cannot change. Surrogates are not counted, official
individual DQs are counted with zero RP, and future DQs are not predicted.
User outcome overrides are available only when the empirical samples support
the stated outcome. The remaining matches are sampled independently; event
drift, alliance interaction, future DQs, and correlated robot failures remain
unmodeled. The tool uses RP/match fractions without rounding; missing future
FMS tiebreak components are represented by exact best/worst ordinal
possibilities within each RP tie rather than by an arbitrary team-number
ordering. Initial #1 seed, top-eight and focus-team rank histograms reflect
definite and possible frequencies within those simulated RP tie groups. These
are conditional sample frequencies, not statistical confidence intervals.

Initial #1 seed is the top captain opportunity; actual alliance-selection
captain status depends on acceptance, selection order, event format and
eligibility. The model **does not** claim actual captain probabilities. Where
there is insufficient historical evidence, incomplete data or failed
validation, the existing deterministic RankSim remains available. Match-level
holdout performance is not evidence that final rank frequencies are
cross-event calibrated. Production-grade calibration requires replay across
multiple complete events, validation of final rank/seed events and known
schedule versions, FMS tiebreak components, and season-specific rules.
