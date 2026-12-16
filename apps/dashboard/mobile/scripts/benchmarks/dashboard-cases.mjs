import { qualificationScores } from '../../src/features/competition/qualification-scores.ts';
import { filterSchedule } from '../../src/features/competition/schedule-filter.ts';
import { rankedTeams, visiblePicklistRows } from '../../src/features/picklists/picklist-model.ts';
import { coverageItems } from '../../src/features/scouting/coverage-groups.ts';

const homeTeam = 8033;
const qualificationCount = 120;
const matchCount = qualificationCount + 16;
const matches = Array.from({ length: matchCount }, (_, index) => {
  const qualification = index < qualificationCount;
  const number = qualification ? index + 1 : index - qualificationCount + 1;
  const roster = Array.from({ length: 6 }, (_, slot) => ({ number: 4100 + (index * 7 + slot) % 60 }));
  if (index % 8 === 0) roster[(index / 8) % 6] = { number: homeTeam };
  const completed = index < 96;
  return {
    key: '2026fixture_' + (qualification ? 'qm' : 'em') + number,
    label: (qualification ? 'Qual ' : 'Playoff ') + number,
    number, qualification, phase: completed ? 'Completed' : 'Upcoming',
    scores: completed ? { red: { score: index }, blue: { score: index + 10 } } : null,
    red: roster.slice(0, 3), blue: roster.slice(3),
  };
});

const shifts = Array.from({ length: 6 }, (_, index) => ({
  startMatchOrdinalNumber: index * 20 + 1, endMatchOrdinalNumber: (index + 1) * 20,
}));
const scored = Array.from({ length: 150 }, (_, index) => ({
  team: 6000 + index, result: index % 11 === 0 ? null : index * 17 % 101,
}));
const teamOrder = rankedTeams(scored).map(row => row.team);
const teamName = number => 'Circuit ' + number;
const chartTeams = [homeTeam, 4100, 4129, 4141];
const scheduleQueries = ['8033', '41', 'qual 1', 'frc'];
const picklistQueries = ['Circuit 6149', '60', '614', 'no results'];

export const fixtureVersion = 1;
export const dashboardCases = [
  { id: 'schedule-search', input: '136 matches, 4 queries',
    run: i => filterSchedule(matches, 'Qualifiers', scheduleQueries[i % scheduleQueries.length]).length },
  { id: 'scouting-coverage', input: '136 matches, 6 shifts',
    run: () => coverageItems(matches, shifts).length },
  { id: 'team-score-history', input: '136 matches, 4 teams',
    run: i => qualificationScores(matches, chartTeams[i % chartTeams.length]).length },
  { id: 'picklist-rank', input: '150 weighted results',
    run: () => rankedTeams(scored)[0].result },
  { id: 'picklist-search', input: '150 ranked teams, 4 queries',
    run: i => visiblePicklistRows(teamOrder, picklistQueries[i % picklistQueries.length], teamName).length },
];
