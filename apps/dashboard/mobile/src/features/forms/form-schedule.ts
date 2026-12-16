import type { Match, Scout } from '../../lib/api';
import type { Form, FormShift, FormTarget } from './form-model';

export function formStations(target: FormTarget) {
  return target === 'alliance'
    ? [{ key: 'red', side: 'red' }, { key: 'blue', side: 'blue' }] as const
    : [
      { key: 'R1', side: 'red', index: 0 }, { key: 'R2', side: 'red', index: 1 }, { key: 'R3', side: 'red', index: 2 },
      { key: 'B1', side: 'blue', index: 0 }, { key: 'B2', side: 'blue', index: 1 }, { key: 'B3', side: 'blue', index: 2 },
    ] as const;
}

export function matchingShift(shifts: FormShift[], match: Match) {
  const level = match.qualification ? 'qualification' : /_em\d+$/.test(match.key) ? 'elimination' : undefined;
  return shifts.find(shift => shift.level === level && shift.start <= match.number && shift.end >= match.number);
}

export function describeShift(shift: FormShift) {
  return shift.name.trim() || (shift.level === 'qualification' ? 'Quals ' : 'Eliminations ') + shift.start + '–' + shift.end;
}

export function validateFormShifts(shifts: FormShift[], target: FormTarget) {
  const stations = formStations(target);
  for (const shift of shifts) {
    if (!Number.isInteger(shift.start) || !Number.isInteger(shift.end) || shift.start < 1 || shift.end < shift.start) {
      return 'Enter a valid match range.';
    }
    const scouters = stations.flatMap(station => shift.slots[station.key] ?? []);
    if (new Set(scouters).size !== scouters.length) return 'A scouter cannot cover two stations in the same shift.';
  }
  const ordered = shifts.slice().sort((a, b) => a.level.localeCompare(b.level) || a.start - b.start);
  if (ordered.some((shift, index) => index > 0 && ordered[index - 1].level === shift.level && ordered[index - 1].end >= shift.start)) {
    return 'Shifts for the same competition level cannot overlap.';
  }
  return undefined;
}

export function formSchedule(form: Form, matches: Match[], scouts: Scout[]) {
  const names = new Map(scouts.map(scout => [scout.uuid, scout.name]));
  const responseIndex = new Set(form.responses.filter(response => !response.voided).map(response =>
    JSON.stringify([response.match, form.target === 'alliance' ? response.alliance : response.team, response.scouter])));
  const rows = matches.filter(match => match.qualification || /_em\d+$/.test(match.key)).map(match => {
    const shift = matchingShift(form.shifts, match);
    const stations = formStations(form.target).map(station => {
      const lineup = match[station.side];
      const target = 'index' in station ? lineup[station.index]?.number : station.side;
      const teams = 'index' in station ? lineup.slice(station.index, station.index + 1) : lineup;
      const assigned = (shift?.slots[station.key] ?? []).map(id => {
        const name = names.get(id) ?? id;
        const submitted = [match.key, match.label].some(key => [id, name].some(person =>
          responseIndex.has(JSON.stringify([key, target, person]))));
        return { id, name, submitted };
      });
      return { ...station, teams, assigned };
    });
    return { match, shift, stations };
  });
  return rows;
}

export function assignmentCoverage(rows: ReturnType<typeof formSchedule>) {
  const assignedMatches = new Set<string>(), submittedMatches = new Set<string>();
  const teams = new Set<number>(), assignedTeams = new Set<number>(), submittedTeams = new Set<number>();
  let totalSlots = 0, assignedSlots = 0, submittedSlots = 0;
  for (const row of rows) for (const station of row.stations) {
    if (!station.teams.length) continue;
    totalSlots++;
    for (const team of station.teams) teams.add(team.number);
    if (station.assigned.length) {
      assignedSlots++;
      assignedMatches.add(row.match.key);
      for (const team of station.teams) assignedTeams.add(team.number);
    }
    if (station.assigned.some(person => person.submitted)) {
      submittedSlots++;
      submittedMatches.add(row.match.key);
      for (const team of station.teams) submittedTeams.add(team.number);
    }
  }
  return [
    { label: 'matches', submitted: submittedMatches.size, assigned: assignedMatches.size, total: rows.length },
    { label: 'teams', submitted: submittedTeams.size, assigned: assignedTeams.size, total: teams.size },
    { label: 'coverage', submitted: submittedSlots, assigned: assignedSlots, total: totalSlots },
  ];
}
