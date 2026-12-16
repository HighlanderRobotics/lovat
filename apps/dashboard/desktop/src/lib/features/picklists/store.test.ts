import { expect, test, vi } from 'vitest';
import type { DashboardDataSource } from '#lib/data/source.ts';
import { PicklistsStore } from './store.svelte.ts';

const { analyze } = vi.hoisted(() => ({ analyze: vi.fn() }));
vi.mock('#lib/api/endpoints.ts', () => ({
	picklistAnalysisQuery: (...args: unknown[]) => ({
		fn: () => analyze(...args),
	}),
}));

test('the analysis ranking reflects new weights without overwriting a manual list', async () => {
	analyze.mockImplementation(
		(_flags: string[], weights: { path: string; value: number }[]) => {
			const autoWeight = weights.find(
				({ path }) => path === 'autoPoints',
			)!.value;
			return Promise.resolve([
				{
					teamNumber: 8033,
					result: 5,
					zScoresWeighted: [],
					zScoresUnweighted: [],
					flags: [],
				},
				{
					teamNumber: 1678,
					result: autoWeight,
					zScoresWeighted: [],
					zScoresUnweighted: [],
					flags: [],
				},
			]);
		},
	);
	const store = new PicklistsStore();
	const api = { kind: 'api' } as DashboardDataSource;
	const low = await store.getWeightedRankings(api, { 'Auto Points': 1 });
	const high = await store.getWeightedRankings(api, { 'Auto Points': 9 });
	expect(low.teams).toEqual([8033, 1678]);
	expect(high.teams).toEqual([1678, 8033]);
	const target = store.picklist!;
	store.applyRankings(target, low);
	expect(target.teams).toEqual([8033, 1678]);
	target.unlocked = true;
	store.applyRankings(target, high);
	expect(target.teams).toEqual([8033, 1678]);
	expect(target.scores?.[1678]).toBe(9);
	store.resetOrder();
	expect(target.teams).toEqual([1678, 8033]);
});
