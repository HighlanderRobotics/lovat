import { describe, expect, it } from 'vitest';
import {
	compareAlliance,
	filterObservations,
	reliabilityLabel,
	validationQueue,
	type ReportIndexRow,
	type ValidationMatch,
} from './model.ts';

const slot = (team: number, index: number, count = 1) => ({
	team,
	key: '2026test_qm1_' + index,
	ownReports: count,
	externalReports: 0,
});
const match: ValidationMatch = {
	key: '2026test_qm1',
	label: 'Q1',
	number: 1,
	completed: true,
	red: [slot(100, 0, 3), slot(200, 1, 0), slot(300, 2)],
	blue: [slot(400, 3), slot(500, 4), slot(600, 5)],
};
const report = (
	id: string,
	scout: string,
	overrides: Partial<ReportIndexRow> = {},
): ReportIndexRow => ({
	id,
	matchKey: '2026test_qm1_0',
	team: 100,
	scouterId: scout,
	scouter: scout,
	flagged: false,
	reliability: 'UNVERIFIED',
	...overrides,
});
describe('event report validation', () => {
	it('uses complete schedule counts when the report index is capped or sparse', () => {
		const rows = validationQueue(
			[match, { ...match, key: 'future', completed: false }],
			[],
		);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			covered: 5,
			missing: 1,
			extra: 2,
			flagged: 0,
			sameScoutDuplicates: 0,
		});
	});
	it('distinguishes multi-scout evidence from repeated submissions by the same scouter', () => {
		const rows = validationQueue(
			[match],
			[
				report('1', 'first'),
				report('1', 'first'),
				report('2', 'second'),
				report('3', 'first', { flagged: true }),
				report('4', 'third', {
					reliability: 'BAD_REPORT',
					matchKey: '2026test_qm1_2',
					team: 300,
				}),
				report('5', 'first', { team: 600 }),
				report('6', 'first', { matchKey: '2026elsewhere_qm1_0' }),
			],
		);
		expect(rows[0]).toMatchObject({
			sameScoutDuplicates: 1,
			flagged: 2,
			extra: 2,
		});
		expect(rows[0].indexed.map((r) => r.id)).toEqual(['1', '2', '3', '4']);
	});
	it('does not convert an unknown or partial expected score to zero', () => {
		const estimates = new Map([
			['2026test_qm1_0', { points: 0, samples: 1 }],
			['2026test_qm1_1', { points: 25, samples: 1 }],
		]);
		const missing = compareAlliance(
			{ score: 70, fouls: 5 },
			match.red,
			estimates,
		);
		expect(missing).toMatchObject({
			official: 65,
			estimated: null,
			delta: null,
			robots: 2,
		});
		estimates.set('2026test_qm1_2', { points: 40, samples: 2 });
		expect(compareAlliance({ score: 70 }, match.red, estimates)).toMatchObject({
			official: null,
			estimated: 65,
			delta: null,
		});
		expect(
			compareAlliance({ score: 70, fouls: 5 }, match.red, estimates),
		).toMatchObject({
			official: 65,
			estimated: 65,
			delta: 0,
			robots: 3,
			samples: 4,
		});
		estimates.set('2026test_qm1_0', { points: 100, samples: 0 });
		expect(
			compareAlliance({ score: 70, fouls: 0 }, match.red, estimates).estimated,
		).toBeNull();
	});
	it('reports unknown status rather than guessing report or robot reliability', () => {
		expect(reliabilityLabel()).toBe('Not available');
		expect(reliabilityLabel('UNVERIFIED')).toBe('Unverified');
		expect(reliabilityLabel('VERIFIED', true)).toBe('Flagged');
	});
	it('searches qualitative evidence and limits the explicit issue filter to recorded robot issues', () => {
		const observations = [
			{
				id: 'note',
				team: 8033,
				scouter: 'Alice',
				note: 'Defense effective',
				issue: '',
				reliability: 'VERIFIED',
			},
			{
				id: 'issue',
				team: 8433,
				scouter: 'Bob',
				note: '',
				issue: 'Drive broke',
			},
		];
		expect(
			filterObservations(observations, 'defense', false).map((r) => r.id),
		).toEqual(['note']);
		expect(filterObservations(observations, '', true).map((r) => r.id)).toEqual(
			['issue'],
		);
		expect(
			filterObservations(observations, '8433', false).map((r) => r.id),
		).toEqual(['issue']);
	});
});
