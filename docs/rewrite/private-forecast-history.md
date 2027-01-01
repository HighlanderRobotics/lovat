# Immutable team scouting forecasts

The desktop Strategy Sandbox now offers a separate server-backed forecast history
alongside the official-score, device-only OPR baseline. It captures the existing
2026 robot-point mean baseline only for a confirmed future qualification,
using at least two eligible prior official qualifications with actual scouting
observations for each of six robots. The latest 16 prior eligible matches per
robot are bounded to at most 96 team-match keys. Missing or ambiguous observations
are not zeros. Team number and event-local robot build must match; aliases or
rebuilt robots in another event are never pooled.

Only verified Dashboard sessions can read their active team's records, and only
scouting leads can capture. The API intersects current authorization with the
active team's own source and this event. No partner, public sharing or other
team's scouting source is captured. Preferences that exclude the own team or
this event deny the read as well as the capture. Server snapshots use a dedicated
resource kind excluded from generic CRUD; the first capture is immutable and a
repeat returns it without recomputation. Team context and official lineup/timing
are checked again before storing it. Private forecasts are fetched without the
persistent desktop API cache.

For accuracy evaluation, official results and actual start must prove capture
preceded the match, the six stations must still have the same robot identities,
and official scores/timing must be complete. Lost/changed/incomplete results
remain explicitly unscored. These are additive scouting point estimates, not
calibrated win probabilities, inferred defense values or a claim about FMS
penalty/bonus handling. No retrospective capture or future-season model is
implied. An own-team-only snapshot intentionally avoids persisting derived data
from a revocable external grant.
