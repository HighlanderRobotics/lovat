import { describe, expect, it } from 'vitest';
import type { TeamStanding } from '#lib/data/model.ts';
import { rankingRows } from './model.ts';
const standing = (
	number: number,
	score: number | null,
	rank: number | null = null,
	record: string | null = null,
): TeamStanding => ({
	team: { number, name: `Team ${number}`, branding: {} },
	eventId: 'event',
	rank,
	record,
	rankingPoints: null,
	played: null,
	averageScore: score,
});
describe('ranking projection', () => {
	it('uses competition ranks before search and sorts ties by team number', () => {
		const rows = [
			standing(4, null),
			standing(3, 50),
			standing(2, 50),
			standing(1, 80),
			standing(5, 0),
		];
		expect(
			rankingRows(rows, 'event', 'score').map((row) => [
				row.standing.team.number,
				row.rank,
			]),
		).toEqual([
			[1, 1],
			[2, 2],
			[3, 2],
			[5, 4],
			[4, null],
		]);
		expect(rankingRows(rows, 'event', 'score', 'Team 3')[0].rank).toBe(2);
		expect(rows[0].team.number).toBe(4);
	});
	it('preserves provider ranks, excludes other events and keeps unpublished values missing', () => {
		const rows = [
			standing(1, 0, null),
			standing(2, 80, 5),
			{ ...standing(3, 100, 1), eventId: 'other' },
		];
		expect(
			rankingRows(rows, 'event', 'official').map((row) => row.rank),
		).toEqual([5, null]);
		expect(rankingRows(rows, 'event', 'official', 'no match')).toEqual([]);
	});
	it('orders records by their played population without treating unplayed as losses', () => {
		const rows = [
			standing(1, null, null, '0-0-0'),
			standing(2, null, null, '2-2-0'),
			standing(3, null, null, '4-4-0'),
			standing(4, null, null, '0-1-0'),
		];
		expect(
			rankingRows(rows, 'event', 'record').map((row) => [
				row.standing.team.number,
				row.rank,
			]),
		).toEqual([
			[2, 1],
			[3, 1],
			[4, 3],
			[1, null],
		]);
	});
});
