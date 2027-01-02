const roles = ['Cycling', 'Scoring', 'Feeding', 'Defending', 'Immobile'];
const autoClimbs = ['None', 'Failed', 'Succeeded'];
const endgameClimbs = ['None', 'Failed', 'L1', 'L2', 'L3'];
const accuracyBands = ['<50%', '50–60%', '60–70%', '70–80%', '80–90%', '90–100%'];
const actions = ['Started scoring', 'Finished scoring', 'Started the match', 'Started camping', 'Stopped camping',
  'Started contact defending', 'Stopped contact defending', 'Took in fuel', 'Expelled fuel', 'Disrupted neutral zone fuel',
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

type ShotTotals = { hubShots: number | null; throughput: number | null };

export function scoutReportShotTotals(raw: unknown): ShotTotals | null {
  if (!raw || typeof raw !== 'object' || !('events' in raw) || !Array.isArray(raw.events) || raw.events.length === 0) return null;
  let hub: number | null = 0;
  let feed: number | null = 0;
  for (const event of raw.events) {
    if (!event || typeof event !== 'object' || typeof event.action !== 'string') return null;
    const count = nonnegative(event.quantity);
    if (event.action === 'STOP_SCORING') {
      hub = hub === null || count === null ? null : hub + count;
    } else if (event.action === 'STOP_FEEDING') {
      feed = feed === null || count === null ? null : feed + count;
    }
  }
  return { hubShots: hub, throughput: hub === null || feed === null ? null : hub + feed };
}

export function scoutReportDetail(value: unknown, shots?: ShotTotals | null) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const report = value as Record<string, unknown>;
  const noShow = report.noShow === true;
  const defense = nonnegative(report.defenseEffectiveness);
  const driver = nonnegative(report.driverAbility);
  const camping = nonnegative(report.campingDefenseTime);
  const contact = nonnegative(report.contactDefenseTime);
  const feedShots = nonnegative(report.totalBallsFed);
  // A volley count or a point total is not the number of fuel shot at the hub.
  const hubShots = nonnegative(report.hubShots) ?? shots?.hubShots ?? null;
  const throughput = nonnegative(report.totalBallThroughput ?? report.totalFuelOutputted) ?? shots?.throughput ?? null;
  const roleNames = Array.isArray(report.robotRoles) ? [...new Set(report.robotRoles.flatMap(role => labelAt(roles, role) ?? []))] : [];
  const summary = {
    noShow,
    score: nonnegative(report.totalPoints),
    roles: roleNames.join(', ') || null,
    notes: cleanText(report.note),
    robotIssue: cleanText(report.robotBrokeDescription),
    excluded: typeof report.reliability === 'string' && report.reliability.startsWith('FLAGGED'),
    sections: [
      { title: 'Scoring & Feeding', rows: [
        { label: 'Hub Shots', value: hubShots },
        { label: 'Accuracy', value: labelAt(accuracyBands, report.accuracy) },
        { label: 'Feed shots', value: feedShots },
        { label: 'Total Throughput', value: throughput ?? (hubShots === null || feedShots === null ? null : hubShots + feedShots) },
      ] },
      { title: 'Defense', rows: [
        { label: 'Camping Time', value: camping, unit: ' s' },
        { label: 'Contact Time', value: contact, unit: ' s' },
        { label: 'Total Time', value: nonnegative(report.totalDefenseTime) ?? (camping === null || contact === null ? null : camping + contact), unit: ' s' },
      ] },
      { title: 'Rating', rows: [
        { label: 'Driver ability', value: driver !== null && Number.isInteger(driver) && driver >= 1 && driver <= 5 ? driver : null, unit: '/5' },
        // Collection stores the defensive rating as an index from 0 to 4.
        { label: 'Defense Effectiveness', value: defense !== null && Number.isInteger(defense) && defense <= 4 ? defense + 1 : null, unit: '/5' },
      ] },
      { title: 'Climb', rows: [
        { label: 'Auto Climb', value: labelAt(autoClimbs, report.autoClimb) },
        { label: 'Endgame Climb', value: labelAt(endgameClimbs, report.climbResult ?? report.climb) },
      ] },
    ],
  };
  return noShow || summary.score !== null || summary.roles || summary.notes || summary.robotIssue || summary.excluded ||
    summary.sections.some(section => section.rows.some(row => row.value !== null)) ? summary : null;
}

export function scoutReportTimeline(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((event, index) => {
    if (!Array.isArray(event) || event.length < 3) return [];
    const seconds = nonnegative(event[0]);
    if (seconds === null) return [];
    const position = labelAt(positions, event[2]);
    const pointsValue = nonnegative(event[3]);
    // The server returns seconds since match start. Sort stably without rounding across minute boundaries.
    const whole = Math.floor(seconds);
    const action = labelAt(actions, event[1]) ?? 'Scouting event';
    const points = pointsValue ? pointsValue + (pointsValue === 1 ? ' point' : ' points') : null;
    return [{ index, seconds, clock: Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0'),
      action, context: [position, points].filter(Boolean).join(' · '),
      description: action + (position ? ' at ' + position : '') + (points ? ' · ' + points : '') }];
  }).sort((a, b) => a.seconds - b.seconds || a.index - b.index);
}
