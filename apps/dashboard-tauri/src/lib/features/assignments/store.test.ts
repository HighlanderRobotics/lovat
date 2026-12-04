import { describe, expect, it } from 'vitest';
import { createMockDataSource } from '#lib/data/mock/source.ts';
import { AssignmentsStore } from '#lib/features/assignments/store.svelte.ts';
import { UNASSIGNED } from '#lib/data/coverage.ts';

describe('AssignmentsStore', () => {
	it('loads a team form, falling back to the first team form for other targets', async () => {
		const data = createMockDataSource();
		const store = new AssignmentsStore();
		await store.load(data, 'DCMP Super Scouting');
		expect(store.formId).toBe('dcmp-pit');
		await store.load(data, 'SF Pit Scouting');
		expect(store.formId).toBe('sf-pit');
		expect(store.assignmentItems.length).toBeGreaterThan(0);
	});

	it('stages moves, saves only the changes, and survives a reload', async () => {
		const data = createMockDataSource();
		const store = new AssignmentsStore();
		await store.load(data, 'DCMP Pit Scouting');
		store.moveTeam('team:8033', 'Leo K');
		expect(store.dirty).toBe(true);
		expect(store.changes()).toEqual([{ team: 8033, assignee: 'Leo K' }]);
		await store.save(data);
		expect(store.dirty).toBe(false);
		const fresh = new AssignmentsStore();
		await fresh.load(data, 'DCMP Pit Scouting');
		expect(
			fresh.assignmentItems.find((t) => t.number === '8033')?.assignee,
		).toBe('Leo K');
	});

	it('keeps staged edits when a save fails, and discard restores the saved state', async () => {
		const data = createMockDataSource();
		const store = new AssignmentsStore();
		await store.load(data, 'DCMP Pit Scouting');
		store.moveTeam('team:114', 'Not A Scouter');
		await expect(store.save(data)).rejects.toThrow();
		expect(store.dirty).toBe(true);
		expect(
			store.assignmentItems.find((t) => t.number === '114')?.assignee,
		).toBe('Not A Scouter');
		store.discard();
		expect(
			store.assignmentItems.find((t) => t.number === '114')?.assignee,
		).toBe('Collin C');
	});

	it('keeps staged edits when the same form is reopened', async () => {
		const data = createMockDataSource();
		const store = new AssignmentsStore();
		await store.load(data, 'DCMP Pit Scouting');
		store.moveTeam('team:114', UNASSIGNED);
		await store.load(data, 'DCMP Pit Scouting');
		expect(
			store.assignmentItems.find((t) => t.number === '114')?.assignee,
		).toBe(UNASSIGNED);
	});
});
