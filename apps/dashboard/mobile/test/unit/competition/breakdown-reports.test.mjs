import assert from 'node:assert/strict';
import test from 'node:test';
import { breakdownMatchTitle, breakdownReportGroups } from '../../../src/features/competition/breakdown-reports.ts';
import { abbreviatedMatchLabel, filterSchedule } from '../../../src/features/competition/schedule-filter.ts';

test('breakdown groups combine the same report’s segment rows without merging external teams', () => {
  const key = '2026demo_qm12_0';
  const base = { key, scouter: null, tournamentName: 'Demo' };
  const rows = [
    { ...base, sourceTeam: 9902, breakdown: 'SCORING' },
    { ...base, sourceTeam: 9902, breakdown: 'FEEDING' },
    { ...base, sourceTeam: 9903, breakdown: 'SCORING' },
    { ...base, sourceTeam: 9903, breakdown: null },
  ];
  const { reports, name } = breakdownReportGroups(rows, 'SCORING').get('2026demo');
  assert.equal(name, 'Demo');
  assert.deepEqual(reports.map(report => [report.row.sourceTeam, report.labels]), [
    [9902, 'Scoring, Feeding'], [9903, 'Scoring'],
  ]);
  assert.equal(breakdownReportGroups(rows, 'FEEDING').get('2026demo').reports.length, 1);
});

test('short fixture labels remain searchable alongside original match names', () => {
  const row = { key: '2026demo_qm12', label: 'Qualification 12', number: 12, qualification: true, red: [], blue: [] };
  assert.equal(abbreviatedMatchLabel(row), 'Q12');
  assert.equal(breakdownMatchTitle(row.key + '_0'), 'Q12');
  assert.equal(abbreviatedMatchLabel({ ...row, qualification: false, label: 'Final 1' }), 'Final 1');
  assert.deepEqual(filterSchedule([row], 'Qualifiers', ' q12 '), [row]);
  assert.deepEqual(filterSchedule([row], 'Qualifiers', 'Qualification 12'), [row]);
});
