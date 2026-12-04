import { describe, expect, it } from 'vitest';
import { createMockDataSource } from '#lib/data/mock/source.ts';
import { DataSourceError } from '#lib/data/source.ts';
import { mockOptionsFromSearch } from '#lib/data/scenario.ts';

describe('mock data source', () => {
	it('serves coherent standings and team-form assignments for the current event', async () => {
		const data = createMockDataSource();
		const event = await data.currentEvent();
		const standings = await data.listStandings(event.id);
		expect(standings.length).toBeGreaterThan(4);
		expect(standings.map((s) => s.rank)).toEqual(
			[...standings.map((s) => s.rank)].sort((a, b) => (a ?? 0) - (b ?? 0)),
		);
		const forms = await data.listForms();
		const pit = forms.find((f) => f.name === 'DCMP Pit Scouting')!;
		const targets = await data.listTeamAssignments(pit.id);
		const numbers = targets.map((t) => t.team.number);
		expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
		for (const standing of standings)
			expect(numbers).toContain(standing.team.number);
		expect(targets.find((t) => t.team.number === 114)).toMatchObject({
			assignee: 'Collin C',
			submitted: true,
		});
		expect(targets.find((t) => t.team.number === 8033)?.assignee).toBeNull();
	});

	it('returns copies, so callers cannot mutate mock state', async () => {
		const data = createMockDataSource();
		const [first] = await data.listTeamAssignments('dcmp-pit');
		first!.assignee = 'Somebody';
		const [again] = await data.listTeamAssignments('dcmp-pit');
		expect(again!.assignee).not.toBe('Somebody');
	});

	it('saves a batch atomically and keeps submitted responses', async () => {
		const data = createMockDataSource();
		const saved = await data.saveTeamAssignments('dcmp-pit', [
			{ team: 114, assignee: 'Leo K' },
			{ team: 8033, assignee: 'Jack S' },
		]);
		expect(saved.find((t) => t.team.number === 114)).toMatchObject({
			assignee: 'Leo K',
			submitted: true,
		});
		await expect(
			data.saveTeamAssignments('dcmp-pit', [
				{ team: 5940, assignee: 'Ted E' },
				{ team: 5940, assignee: 'Not A Scouter' },
			]),
		).rejects.toBeInstanceOf(DataSourceError);
		const after = await data.listTeamAssignments('dcmp-pit');
		expect(after.find((t) => t.team.number === 5940)?.assignee).toBe('Jack S');
		expect(after.find((t) => t.team.number === 8033)?.assignee).toBe('Jack S');
	});

	it('rejects targets outside the form and non-team forms', async () => {
		const data = createMockDataSource();
		await expect(
			data.saveTeamAssignments('dcmp-pit', [{ team: 1, assignee: null }]),
		).rejects.toMatchObject({ code: 'invalid' });
		await expect(
			data.saveTeamAssignments('dcmp-super', []),
		).rejects.toMatchObject({ code: 'invalid' });
		expect(await data.listTeamAssignments('dcmp-super')).toEqual([]);
		await expect(data.listTeamAssignments('missing')).rejects.toMatchObject({
			code: 'not-found',
		});
	});

	it('reset discards mutations', async () => {
		const data = createMockDataSource();
		await data.saveTeamAssignments('dcmp-pit', [{ team: 114, assignee: null }]);
		data.reset();
		const targets = await data.listTeamAssignments('dcmp-pit');
		expect(targets.find((t) => t.team.number === 114)?.assignee).toBe(
			'Collin C',
		);
	});

	it('supports empty and failure scenarios', async () => {
		const empty = createMockDataSource({ scenario: 'empty' });
		const event = await empty.currentEvent();
		expect(await empty.listStandings(event.id)).toEqual([]);
		expect(await empty.listForms()).toEqual([]);
		const failing = createMockDataSource({ scenario: 'failure' });
		await expect(failing.currentEvent()).rejects.toMatchObject({
			code: 'unavailable',
		});
	});

	it('reads scenario and latency from the URL and ignores unknown values', () => {
		expect(mockOptionsFromSearch('?scenario=empty&latency=300')).toEqual({
			scenario: 'empty',
			latencyMs: 300,
		});
		expect(mockOptionsFromSearch('?scenario=bogus&latency=-5')).toEqual({
			scenario: 'success',
			latencyMs: 0,
		});
	});
});
