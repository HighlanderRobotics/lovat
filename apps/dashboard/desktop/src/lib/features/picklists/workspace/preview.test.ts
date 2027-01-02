import { describe, expect, it } from 'vitest';
import { createMockDataSource } from '#lib/data/mock/source.ts';
import { buildPicklistMetricRows, scorePicklistRows } from './metrics.ts';
import { makePicklistPreview, sampleCriteria, sampleNote } from './preview.ts';

describe('complete mock picklist data', () => {
	it('seeds every roster team, preserves official snapshots, and never mutates its schedule', async () => {
		const source = createMockDataSource();
		const event = await source.currentEvent();
		const standings = await source.listStandings(event.id);
		const roster = standings.map((s) => s.team);
		const schedule = await source.listSchedule(event.id);
		const original = JSON.stringify(schedule);
		const preview = makePicklistPreview(schedule, roster);
		const rows = buildPicklistMetricRows(
			roster,
			standings,
			event.id,
			preview.schedule,
			preview.series,
		);
		const scores = scorePicklistRows(
			rows,
			sampleCriteria.map((criterion) => ({
				id: criterion.metric,
				weight: criterion.weight,
			})),
		);
		expect(rows).toHaveLength(38);
		for (const row of rows) {
			expect(row.cells['scout:totalPoints'].value).not.toBeNull();
			expect(row.cells['scout:reportCoverage'].value).toBeGreaterThan(0);
			expect(scores[row.team.number]).not.toBeNull();
			expect(sampleNote(row.team.number)).not.toBe('');
		}
		expect(JSON.stringify(schedule)).toBe(original);
		expect(preview).toEqual(makePicklistPreview(schedule, roster));
		expect(
			preview.schedule.matches.find((match) => match.number === 1)?.scores?.red
				.score,
		).toBe(8);
		expect(
			preview.schedule.matches.filter((match) => match.phase !== 'completed'),
		).toEqual(schedule.matches.filter((match) => match.phase !== 'completed'));
	});
});
