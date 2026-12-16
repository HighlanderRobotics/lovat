import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverageGroups, coverageItems } from '../../../src/features/scouting/coverage-groups.ts';

const match = (number, qualification = true) => ({ key: (qualification ? 'Q' : 'E') + number, number, qualification });
const shift = (startMatchOrdinalNumber, endMatchOrdinalNumber) => ({ startMatchOrdinalNumber, endMatchOrdinalNumber });
const keys = groups => groups.map(rows => rows.map(row => row.key));

test('handles an empty schedule and splits qualifications from eliminations without shifts', () => {
  assert.deepEqual(coverageGroups([], [shift(1, 4)]), []);
  assert.deepEqual(keys(coverageGroups([match(1), match(2), match(1, false)])), [['Q1', 'Q2'], ['E1']]);
});

test('splits on shift starts and after shift ends using one-based schedule ordinals', () => {
  const matches = [match(55), match(56), match(57), match(58), match(59), match(1, false), match(2, false)];
  assert.deepEqual(keys(coverageGroups(matches, [shift(2, 3), shift(4, 4), shift(7, 7)])),
    [['Q55'], ['Q56', 'Q57'], ['Q58'], ['Q59'], ['E1'], ['E2']]);
});

test('preserves prior groups and row references on a 100-match schedule', () => {
  const matches = Array.from({ length: 100 }, (_, i) => i < 80 ? match(i + 1) : match(i - 79, false));
  const shifts = Array.from({ length: 10 }, (_, i) => shift(2 + 9 * i, 6 + 9 * i));
  const expected = [];
  for (const [index, row] of matches.entries()) {
    const ordinal = index + 1;
    if (!index || row.qualification !== matches[index - 1].qualification ||
      shifts.some(range => range.startMatchOrdinalNumber === ordinal || range.endMatchOrdinalNumber + 1 === ordinal)) expected.push([]);
    expected.at(-1).push(row);
  }
  const actual = coverageGroups(matches, shifts);
  assert.deepEqual(actual, expected);
  assert.equal(actual.flat()[80], matches[80]);
  assert.equal(coverageGroups(matches, [shift(1, 100)]).flat().length, 100);
});

test('one window item per match plus stable headings and section boundaries', () => {
  const rows = [match(11), match(12), match(13), match(1, false)];
  const entries = coverageItems(rows, [shift(2, 3)]);
  assert.deepEqual(entries.filter(item => item.kind === 'heading').map(item => [item.key, item.title]),
    [['heading:Q11', 'Quals 11–11'], ['heading:Q12', 'Quals 12–13'], ['heading:E1', 'Eliminations 1–1']]);
  const matches = entries.filter(item => item.kind === 'match');
  assert.deepEqual(matches.map(item => [item.key, item.first, item.last]), [
    ['Q11', true, true], ['Q12', true, false], ['Q13', false, true], ['E1', true, true],
  ]);
  assert.equal(matches[2].match, rows[2]);
});
