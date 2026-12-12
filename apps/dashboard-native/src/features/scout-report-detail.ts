const roles = ['Cycling', 'Scoring', 'Feeding', 'Defending', 'Immobile'];
const autoClimbs = ['None', 'Failed', 'Succeeded'];
const endgameClimbs = ['None', 'Failed', 'L1', 'L2', 'L3'];
const actions = ['Started scoring', 'Finished scoring', 'Started the match', 'Started camping', 'Stopped camping',
  'Started contact defending', 'Stopped contact defending', 'Took in fuel', 'Outtaked fuel', 'Disrupted neutral zone fuel',
  'Crossed into the neutral zone', 'Started climbing', 'Started feeding', 'Finished feeding'];
const positions = ['the left trench', 'the left bump', 'the hub', 'the right trench', 'the right bump',
  'the neutral zone', 'the depot', 'the outpost'];

const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
const nonnegative = (value: unknown) => {
  const number = finite(value);
  return number !== null && number >= 0 ? number : null;
};
const cleanText = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;
const labelAt = (choices: readonly string[], index: unknown) =>
  typeof index === 'number' && Number.isSafeInteger(index) ? choices[index] ?? null : null;

export function scoutReportDetail(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const report = value as Record<string, unknown>;
  const defense = nonnegative(report.defenseEffectiveness);
  const roleNames = Array.isArray(report.robotRoles) ? [...new Set(report.robotRoles.flatMap(role => labelAt(roles, role) ?? []))] : [];
  const summary = {
    score: nonnegative(report.totalPoints),
    roles: roleNames.join(', ') || null,
    notes: cleanText(report.note),
    robotIssue: cleanText(report.robotBrokeDescription),
    excluded: typeof report.reliability === 'string' && report.reliability.startsWith('FLAGGED'),
    sections: [
      { title: 'Scoring & Feeding', rows: [
        { label: 'Scoring rate', value: nonnegative(report.scoringRate) },
        { label: 'Accuracy', value: nonnegative(report.accuracy) },
        { label: 'Fuel fed', value: nonnegative(report.totalBallsFed) },
        { label: 'Volleys', value: nonnegative(report.volleys) },
      ] },
      { title: 'Defense', rows: [
        { label: 'Camping time (s)', value: nonnegative(report.campingDefenseTime) },
        { label: 'Contact time (s)', value: nonnegative(report.contactDefenseTime) },
      ] },
      { title: 'Rating', rows: [
        { label: 'Driver ability /5', value: nonnegative(report.driverAbility) },
        // Collection stores the defensive rating as an index from 0 to 4.
        { label: 'Defense effectiveness /5', value: defense !== null && Number.isInteger(defense) && defense <= 4 ? defense + 1 : null },
      ] },
      { title: 'Climb', rows: [
        { label: 'Auto climb', value: labelAt(autoClimbs, report.autoClimb) },
        { label: 'Endgame climb', value: labelAt(endgameClimbs, report.climbResult ?? report.climb) },
      ] },
    ],
  };
  return summary.score !== null || summary.roles || summary.notes || summary.robotIssue || summary.excluded ||
    summary.sections.some(section => section.rows.some(row => row.value !== null)) ? summary : null;
}

export function scoutReportTimeline(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((event, index) => {
    if (!Array.isArray(event) || event.length < 3) return [];
    const seconds = nonnegative(event[0]);
    if (seconds === null) return [];
    const position = labelAt(positions, event[2]);
    const quantity = nonnegative(event[3]);
    // The server returns seconds since match start. Sort stably without rounding across minute boundaries.
    const whole = Math.floor(seconds);
    return [{ index, seconds, clock: Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0'),
      action: labelAt(actions, event[1]) ?? 'Scouting event',
      context: [position, quantity ? quantity + ' fuel' : null].filter(Boolean).join(' · ') }];
  }).sort((a, b) => a.seconds - b.seconds || a.index - b.index);
}
