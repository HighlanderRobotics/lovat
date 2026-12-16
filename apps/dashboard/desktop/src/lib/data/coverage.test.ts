import { describe, expect, it } from 'vitest';
import {
	autoAssign,
	coverageStatus,
	matchesCoverageFilter,
	teamCoverage,
	UNASSIGNED,
} from '#lib/data/coverage.ts';

const targets = [
	{ id: 'a', assignee: 'Jack S', submitted: true },
	{ id: 'b', assignee: 'Jack S' },
	{ id: 'c', assignee: UNASSIGNED },
	{ id: 'd', assignee: 'Collin C' },
	{ id: 'e', assignee: UNASSIGNED, submitted: true },
];

describe('teamCoverage', () => {
	it('counts assigned, submitted and unassigned targets separately', () => {
		expect(teamCoverage(targets)).toEqual({
			total: 5,
			assigned: 3,
			submitted: 2,
			unassigned: 2,
		});
	});

	it('handles a form with no targets', () => {
		expect(teamCoverage([])).toEqual({
			total: 0,
			assigned: 0,
			submitted: 0,
			unassigned: 0,
		});
	});
});

describe('coverage filters', () => {
	it('lets a submitted response win over assignment state', () => {
		expect(targets.map(coverageStatus)).toEqual([
			'submitted',
			'assigned',
			'unassigned',
			'assigned',
			'submitted',
		]);
	});

	it('partitions targets so every one appears under exactly one non-All filter', () => {
		for (const target of targets) {
			const hits = (['Assigned', 'Submitted', 'Unassigned'] as const).filter(
				(filter) => matchesCoverageFilter(target, filter),
			);
			expect(hits).toHaveLength(1);
			expect(matchesCoverageFilter(target, 'All')).toBe(true);
		}
	});
});

describe('autoAssign', () => {
	it('fills only unassigned, unsubmitted targets and keeps existing assignments', () => {
		const result = autoAssign(targets, ['Jack S', 'Collin C'], 10);
		expect(result.map((t) => t.assignee)).toEqual([
			'Jack S',
			'Jack S',
			'Collin C',
			'Collin C',
			UNASSIGNED,
		]);
	});

	it('counts existing assignments toward capacity and leaves leftovers unassigned', () => {
		const pool = [
			{ assignee: 'Jack S' },
			{ assignee: UNASSIGNED },
			{ assignee: UNASSIGNED },
			{ assignee: UNASSIGNED },
		];
		const result = autoAssign(pool, ['Jack S', 'Collin C'], 1);
		expect(result.map((t) => t.assignee)).toEqual([
			'Jack S',
			'Collin C',
			UNASSIGNED,
			UNASSIGNED,
		]);
	});

	it('balances new work toward the least-loaded scouter', () => {
		const pool = [
			{ assignee: 'Jack S' },
			{ assignee: 'Jack S' },
			{ assignee: UNASSIGNED },
			{ assignee: UNASSIGNED },
		];
		expect(
			autoAssign(pool, ['Jack S', 'Collin C'], 5).map((t) => t.assignee),
		).toEqual(['Jack S', 'Jack S', 'Collin C', 'Collin C']);
	});

	it('does nothing without scouters', () => {
		expect(autoAssign(targets, [], 10)).toEqual(targets);
	});
});
