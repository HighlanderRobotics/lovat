import { describe, expect, test } from 'vitest';
import {
	criteriaWeights,
	nextSort,
	sortPicklistRows,
	partnerRanks,
	rankDelta,
} from './planning.ts';
import {
	availableRanks,
	canRecord,
	draftAlliances,
	draftStatus,
	newDraft,
	parseDraft,
	recordDraft,
	undoDraft,
} from './live-draft.ts';

describe('desktop picklist planning', () => {
	test('cycles sort without mutating the underlying pick order and keeps missing data last', () => {
		const original = [
			{ team: 3, value: 8 },
			{ team: 1, value: null },
			{ team: 2, value: 4 },
		];
		const asc = nextSort(null, 'score');
		const desc = nextSort(asc, 'score');
		const ids = (sort: typeof asc) =>
			sortPicklistRows(original, sort, (row) => row.value).map(
				(row) => row.team,
			);
		expect(ids(asc)).toEqual([2, 3, 1]);
		expect(ids(desc)).toEqual([3, 2, 1]);
		expect(ids(nextSort(desc, 'score'))).toEqual([3, 1, 2]);
		expect(original.map((row) => row.team)).toEqual([3, 1, 2]);
	});
	test('round criteria are explicit, distinct, editable valid weights', () => {
		const first = criteriaWeights('first'),
			second = criteriaWeights('second'),
			defensive = criteriaWeights('defensive');
		expect(first['Total Points']).toBeGreaterThan(second['Total Points']);
		expect(defensive['Defense Effectiveness']).toBeGreaterThan(
			first['Defense Effectiveness'],
		);
		expect(Object.keys(first)).toEqual(Object.keys(defensive));
		for (const criteria of [first, second, defensive])
			expect(
				Object.values(criteria).every((value) => value >= 0 && value <= 10),
			).toBe(true);
	});
	test('compares ranks only when a team appears on both lists', () => {
		const own = partnerRanks([114, 8033]),
			partner = partnerRanks([8033, 5940]);
		expect(rankDelta(own.get(8033), partner.get(8033))).toBe(1);
		expect(rankDelta(own.get(114), partner.get(114))).toBeNull();
	});
});
describe('local live draft', () => {
	test('records valid slots and crosses, forbids duplicate picks, derives deltas, and undoes', () => {
		const original = { ...newDraft([114, 5940, 8033, 7426]), allianceCount: 1 };
		expect(
			canRecord(original, { team: 8033, slot: 'first', alliance: 1 }),
		).toBe(false);
		const captain = recordDraft(original, {
			team: 114,
			slot: 'captain',
			alliance: 1,
		});
		const first = recordDraft(captain, {
			team: 5940,
			slot: 'first',
			alliance: 1,
		});
		const crossed = recordDraft(first, { team: 8033, slot: 'crossed' });
		expect(
			canRecord(crossed, { team: 8033, slot: 'second', alliance: 1 }),
		).toBe(false);
		expect(canRecord(crossed, { team: 7426, slot: 'first', alliance: 1 })).toBe(
			false,
		);
		expect(
			canRecord(crossed, { team: 7426, slot: 'captain', alliance: 0 }),
		).toBe(false);
		expect(draftAlliances(crossed)[0]).toEqual({
			alliance: 1,
			captain: 114,
			first: 5940,
		});
		expect(draftStatus(crossed, 8033)).toBe('Crossed off');
		expect(availableRanks(crossed, original.baseline).get(7426)).toBe(1);
		expect(
			rankDelta(
				partnerRanks(crossed.baseline).get(7426),
				availableRanks(crossed, original.baseline).get(7426),
			),
		).toBe(3);
		expect(undoDraft(crossed)).toEqual(first);
		expect(original.actions).toEqual([]);
	});
	test('restores snapshots from storage and rejects malformed or out-of-event action records', () => {
		const plan = recordDraft(newDraft([114, 8033]), {
			team: 114,
			slot: 'captain',
			alliance: 1,
		});
		expect(
			parseDraft(JSON.parse(JSON.stringify(plan)), [8033, 114], [8033, 114]),
		).toEqual(plan);
		expect(
			parseDraft(
				{
					baseline: [114, 8033],
					actions: [
						{ team: 114, slot: 'invalid' },
						{ team: 1234, slot: 'crossed' },
						{ team: 8033, slot: 'crossed' },
					],
				},
				[114, 8033],
				[114, 8033],
			).actions,
		).toEqual([{ team: 8033, slot: 'crossed' }]);
		expect(parseDraft({ baseline: 'bad' }, [8033], [8033])).toEqual(
			newDraft([8033]),
		);
	});
});
