import type { Event, Profile, Team } from '../api';
import type { Form } from '../../features/forms/form-model';

export const previewEvent: Event = { key: '2026preview', name: 'Preview Invitational', location: 'San Francisco, CA' };

const badge = 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%3E%3Crect%20width%3D%2232%22%20height%3D%2232%22%20rx%3D%226%22%20fill%3D%22%235b477a%22%2F%3E%3C%2Fsvg%3E';
const teams: Team[] = ['Demo Highlanders', 'Demo Circuits', 'Demo Mechanics', 'Demo Switchbacks', 'Demo Bearings', 'Demo Assembly']
  .map((name, i) => ({ number: 9901 + i, name, avatar: badge }));
const emptyTeam: Team = { number: 9907, name: 'Demo No Data', avatar: badge };
export const previewProfile: Profile = {
  id: 'browser-preview', email: 'preview@example.invalid', username: 'Preview Lead',
  role: 'SCOUTING_LEAD', team: { team: teams[0] },
};

const rows = teams.map((team, index) => ({ ...team, rank: index + 1, rankingPoints: 18 - index, matchesPlayed: 7 }));
const scout = { uuid: 'preview-scout', name: 'Sample Scout' };
const form: Form = {
  id: 'preview-pit-form', name: 'Sample pit scouting', description: 'Fixture-only pit questionnaire', target: 'team', owner: 'Preview Lead',
  version: 1, questions: [{ id: 'sample-question', kind: 'Rating', title: 'Intake consistency', hint: '', required: true,
    maximum: 5, minimum: 1, maxPhotos: 1, options: [] }], responses: [], assignments: {}, shifts: [],
  committed: true, acceptResponses: true,
};
const resource = { id: form.id, value: form, revision: 'synthetic-preview-revision', deleted: false };

function match(number: number, finished: boolean, matchType = 0) {
  const entries = number % 2 ? [...teams.slice(3), ...teams.slice(0, 3)] : teams;
  return {
    matchNumber: number, matchType, finished, scouted: finished,
    ...Object.fromEntries(entries.map(({ number }, i) => [
      'team' + (i + 1), { number, scouters: i === 0 ? [{ name: scout.name, scouted: finished }] : [], externalReports: 0 },
    ])),
    ...(finished ? { scores: { red: { score: 130 + number, rankingBonuses: [true, false, true], fouls: 0, autoClimb: 15, climb: 20 },
      blue: { score: 109 + number, rankingBonuses: number === 11 ? undefined : [false, true, false], fouls: 5, climb: 15 } } } : {}),
  };
}

const respond = (value: unknown, status = 200) => ({ value, status });
export function fixtureRequest(path: string, method = 'GET') {
  if (method.toUpperCase() !== 'GET') return respond({ message: 'This preview is read-only. No data was sent.' }, 405);
  if (!path.startsWith('/v1/')) return respond({ message: 'This endpoint has no preview fixture.' }, 404);
  const { pathname, searchParams } = new URL(path, 'https://fixture.invalid');
  const eventPath = '/v1/manager/tournament/' + previewEvent.key;
  switch (pathname) {
    case '/v1/analysis/csvplain': return searchParams.get('tournamentKey') === previewEvent.key
      ? respond('Team,Fuel\r\n9901,17\r\n') : respond({ message: 'Choose the sample event first.' }, 400);
    case '/v1/analysis/reportcsv': return respond('Team,Report,Fuel\r\n9901,1,17\r\n');
    case '/v1/manager/scoutingalliance': return searchParams.get('tournamentKey') === previewEvent.key
      ? respond({ data: {
        ownTeamNumber: 9901, alliance: { id: 'preview-alliance', members: [9901, 9902] },
        availability: { looking: false, note: null, contact: null },
        teams: [
          { teamNumber: 9902, name: 'Demo Circuits', looking: false, note: null, contact: 'scouting@example.invalid', allianceId: 'preview-alliance' },
          { teamNumber: 9903, name: 'Demo Mechanics', looking: true, note: 'Can scout 2 robots', contact: null, allianceId: null },
        ],
        pending: [],
        coverage: [{ ordinal: 12, stations: { R1: [9901], R2: [], R3: [], B1: [], B2: [9902], B3: [] } }],
        partnerShifts: [{ teamNumber: 9902, startOrdinal: 12, endOrdinal: 14, slots: { R1: [], R2: [], R3: [], B1: [], B2: ['Demo Partner Scout'], B3: [] } }],
      } }) : respond({ message: 'Choose the sample event first.' }, 404);
    case '/v1/manager/profile': return respond(previewProfile);
    case '/v1/manager/tournaments': return respond({ tournaments: [previewEvent], count: 1 });
    case '/v1/manager/teams': {
      const filter = searchParams.get('filter')?.toLowerCase() ?? '';
      const listed = teams.filter(team => (team.number + ' ' + team.name).toLowerCase().includes(filter));
      return respond({ teams: listed, count: listed.length });
    }
    case eventPath + '/teams': return respond([...teams, emptyTeam]);
    case eventPath + '/rankedTeams': return respond(rows);
    case eventPath + '/scoutershifts': return respond({ hash: 'fixture', data: [{
      uuid: 'fixture-shift', startMatchOrdinalNumber: 11, endMatchOrdinalNumber: 14,
      team1: [{ uuid: 'red-scout', name: 'Demo Red' }],
      team2: [], team3: [],
      team4: [scout, { uuid: 'long-blue-scout', name: 'Demo ExtremelyLongScoutSurnameThatMustNotWrap' }],
      team5: [], team6: [],
    }] });
    case eventPath + '/alliances': return respond({ alliances: [{ teams: [9901, 9902, 9903], backup: null }, { teams: [9904, 9905, 9906], backup: null }] });
    case '/v1/manager/matches/' + previewEvent.key: return respond([match(11, true), match(12, true), match(13, false), match(14, false), null, match(1, false, 1)]);
    case '/v1/manager/workspace/post-match': return respond({ items: [{ id: 'post-match', revision: 'preview-post-match', deleted: false,
      value: { id: 'post-match', questions: [{ ...form.questions[0], title: 'Post-match driver rating' }] } }], nextSkip: null });
    case '/v1/manager/post-match-responses': return respond({ items: [], nextSkip: null });
    case '/v1/manager/workspace/forms': return respond({ items: [resource], nextSkip: null });
    case '/v1/manager/workspace/forms/' + form.id: return respond(resource);
    case '/v1/manager/workspace/templates':
    case '/v1/manager/workspace/strategies': return respond({ items: [], nextSkip: null });
    case '/v1/manager/mutablepicklists': return respond([{ uuid: 'sample-pick-list', name: 'Sample alliance picks', tournamentKey: previewEvent.key }]);
    case '/v1/manager/mutablepicklists/sample-pick-list': return respond({
      uuid: 'sample-pick-list', name: 'Sample alliance picks', tournamentKey: previewEvent.key, teams: [9902, 9903, 9904],
    });
    case '/v1/manager/picklists': return respond([{ uuid: 'sample-weighted-list', name: 'Sample weighted ranking', tournamentKey: previewEvent.key }]);
    case '/v1/manager/picklists/sample-weighted-list': return respond({
      uuid: 'sample-weighted-list', name: 'Sample weighted ranking', tournamentKey: previewEvent.key,
      totalPoints: 3, autoPoints: 2, teleopPoints: 2, driverAbility: 2, scoringRate: 1, feedingRate: 1,
    });
    case '/v1/analysis/picklist': return searchParams.get('tournamentKey') === previewEvent.key
      ? respond({ teams: [
        { team: 9902, result: 4.75, breakdown: [
          { type: 'totalPoints', result: 3.5 }, { type: 'autoPoints', result: 0 },
          { type: 'teleopPoints', result: 0.75 }, { type: 'driverAbility', result: 0.5 },
          { type: 'scoringRate', result: 0 }, { type: 'feedingRate', result: 0 },
        ], unweighted: [{ type: 'totalPoints', result: 1.17 }] },
        { team: 9903, result: 0, breakdown: [{ type: 'totalPoints', result: 0 }] },
        { team: 9904, result: null },
      ] }) : respond({ message: 'Choose the sample event first.' }, 400);
    case '/v1/manager/apikey': return respond([]);
    case '/v1/manager/scoutershift/scouters': return respond([scout]);
    case '/v1/manager/scouterspage': {
      const archived = searchParams.get('archived') === 'true';
      const group = archived ? 'Archived' : 'Active';
      const sample = Array.from({ length: 20 }, (_, i) => ({ uuid: 'fixture-' + group + '-' + i, name: group + ' Scout ' + String(i + 1).padStart(2, '0') }));
      return respond((archived ? sample : [scout, ...sample]).map(person => ({
        scouterUuid: person.uuid, scouterName: person.name, matchesScouted: 4, missedMatches: 1,
      })));
    }
    case '/v1/manager/scoutreports': return respond([]);
    case '/v1/manager/settings/sources': return respond({ teamSourceRule: { mode: 'EXCLUDE', items: [] }, tournamentSourceRule: { mode: 'INCLUDE', items: [previewEvent.key] } });
    case '/v1/analysis/tournament/' + previewEvent.key + '/record':
      return respond(teams.map((team, index) => ({ teamNumber: team.number, rank: index + 1, value: 1,
        includedMatches: 2, record: { wins: 1, losses: 1, ties: 0 } })));
    case '/v1/analysis/alliance': {
      const numbers = ['teamOne', 'teamTwo', 'teamThree'].map(key => Number(searchParams.get(key)));
      if (new Set(numbers).size !== 3 || !numbers.every(number => teams.some(team => team.number === number))) {
        return respond({ message: 'Choose three sample teams using the alliance query fields.' }, 400);
      }
      return respond({ totalPoints: 147, totalFuelOutputted: 92,
        teams: numbers.map((team, index) => ({ team, averagePoints: 55 - index, role: 0 })) });
    }
    case '/v1/analysis/matchprediction':
      if (searchParams.get('red1') === '9902' && searchParams.get('blue1') === '9905') return respond({ error: 'not enough data' });
      return respond({ redWinning: 0.58, blueWinning: 0.42,
      redAlliance: { totalPoints: 138, teams: [{ team: 9904, role: 1, fuelScored: 33 }] },
      blueAlliance: { totalPoints: 126, teams: [{ team: 9901, role: 0, fuelScored: 47 }] } });
    case '/v1/analysis/qualrankingprediction':
      return respond({ tournamentKey: previewEvent.key, rankings: [9904, 9901, 9902, 9903, 9905, 9906].map((teamNumber, index) => ({
        teamNumber, rankingPoints: 24 - index, matchesPlayed: 8, wins: 6 - index, losses: index + 2, ties: 0,
      })) });
  }
  if (pathname === '/v1/analysis/notes/team/9901') return respond([
    { match: previewEvent.key + '_qm12_0', tournamentName: 'Preview Invitational', notes: 'Fixture red alliance note', sourceTeam: 9901, scouterName: 'Fixture scout' },
    { match: previewEvent.key + '_qm120_0', tournamentName: 'Preview Invitational', notes: 'Do not show this other match note', sourceTeam: 9901, scouterName: 'Fixture scout' },
    { match: '2026preview2_qm20_0', tournamentName: 'Another Preview Event', notes: 'Another event note', sourceTeam: 9902 },
  ]);
  if (pathname === '/v1/analysis/notes/team/9904') return respond([
    { match: previewEvent.key + '_qm12_3', robotBrokeDescription: 'Fixture blue robot issue', sourceTeam: 9904, scouterName: 'Unauthorized fixture author' },
  ]);
  if (pathname.startsWith('/v1/analysis/notes/team/')) return respond([]);
  if (pathname === '/v1/analysis/breakdown/team/9901/robotRoles') return respond([
    { key: previewEvent.key + '_qm12_0', tournamentName: previewEvent.name, scouter: 'Fixture scout', sourceTeam: 9901, breakdown: 'offense' },
    { key: previewEvent.key + '_qm12_0', tournamentName: previewEvent.name, scouter: 'Fixture scout', sourceTeam: 9901, breakdown: 'defense' },
    { key: '2026preview2_qm20_0', tournamentName: 'Another Preview Event', sourceTeam: 9902, breakdown: 'offense' },
    { key: '2026preview2_qm21_0', tournamentName: 'Another Preview Event', sourceTeam: 9902, breakdown: 'continuous_feeding' },
  ]);
  if (pathname === '/v1/analysis/breakdown/team/9907') return respond({});
  if (pathname === '/v1/analysis/breakdown/team/9901') return respond({ robotRoles: { offense: .91, defense: .06, continuous_feeding: .03 } });
  if (pathname === '/v1/analysis/tournament/' + previewEvent.key + '/metric-rankings') {
    const metrics = searchParams.get('metrics')?.split(',') ?? [];
    return respond({ metrics: Object.fromEntries(metrics.flatMap(metric => {
      if (metric === 'totalPoints') return [[metric, [
        { team: 9901, rank: 1, value: 20, name: teams[0].name }, { team: 9902, rank: 1, value: 20, name: teams[1].name },
        { team: 9903, rank: 3, value: 0 }, { team: 9904, rank: 4, value: null },
      ]]];
      if (metric === 'totalDefenseTime') return [[metric, [{ team: 9901, rank: 1, value: 42 }, { team: 9902, rank: 2, value: 0 }]]];
      if (metric === 'totalFuelOutputted') return [[metric, [{ team: 9901, rank: 1, value: 134 }]]];
      return [];
    })) });
  }
  if (pathname === '/v1/analysis/category/team/9907') return respond({});
  if (pathname.startsWith('/v1/analysis/category/team/') && searchParams.get('tournamentKey') === previewEvent.key) {
    return respond({ totalPoints: 20 });
  }
  if (pathname === '/v1/analysis/metric/totalPoints/team/9901' && searchParams.get('tournamentKey') === previewEvent.key) {
    return respond({ result: 20, all: 14, array: [{ match: previewEvent.key + '_qm12', dataPoint: 20 }] });
  }
  if (pathname.startsWith('/v1/analysis/overview/team/')) return respond({});
  if (pathname.startsWith('/v1/analysis/metric/')) return respond({ array: [] });
  if (pathname === '/v1/analysis/scoutreports/match/' + previewEvent.key + '_qm12_0') return respond([
    { uuid: 'preview-report', scouter: { name: 'Fixture A scout', sourceTeamNumber: 9901 } },
    { uuid: 'preview-no-report-data', scouter: { name: 'Fixture B scout', sourceTeamNumber: 9901 } },
  ]);
  if (pathname === '/v1/analysis/metrics/scoutreport/preview-report') return respond({
    totalPoints: 83, robotRoles: [1, 2], scoringRate: 3.5, accuracy: null, totalBallsFed: 0, volleys: 8,
    contactDefenseTime: 17, driverAbility: 3, defenseEffectiveness: 0, autoClimb: 2, climbResult: 3,
    note: 'Synthetic scouting note.', robotBrokeDescription: 'Synthetic intake issue.',
  });
  if (pathname === '/v1/analysis/metrics/scoutreport/preview-no-report-data') return respond({});
  if (pathname === '/v1/analysis/timeline/scoutreport/preview-report') return respond([[62, 1, 2, 18], [3, 2, 8], ['bad', 1, 0]]);
  if (pathname === '/v1/analysis/timeline/scoutreport/preview-no-report-data') return respond([]);
  if (pathname === '/v1/manager/scoutreports/preview-report/flag' ||
      pathname === '/v1/manager/scoutreports/preview-no-report-data/flag') return respond({ flagged: false });
  if (pathname.startsWith('/v1/analysis/scoutreports/match/')) return respond([]);
  return respond({ message: 'This screen has no data fixture for that action.' }, 404);
}
