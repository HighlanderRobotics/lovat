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

test('comparison only uses authorized lists at the active event and preserves selected picklist', async () => {
	const store = new PicklistsStore();
	store.partition = '8033:user';
	store.context = 'api:8033:user:2026demo';
	store.picklists = [
		{
			id: 'own',
			name: 'Own',
			byline: '',
			teams: [114, 8033],
			weights: {},
			source: 'local',
		},
		{
			id: 'partner',
			name: 'Partner',
			byline: '',
			teams: [8033, 114],
			weights: {},
			source: 'local',
			eventId: '2026demo',
			unlocked: true,
		},
		{
			id: 'other-event',
			name: 'Other event',
			byline: '',
			teams: [254],
			weights: {},
			source: 'mutable',
			eventId: '2026other',
		},
	];
	store.picklistId = 'own';
	const api = { kind: 'api' } as DashboardDataSource;
	await expect(
		store.comparisonOrder(api, 'missing', '2026demo'),
	).rejects.toThrow('not available');
	await expect(
		store.comparisonOrder(api, 'other-event', '2026demo'),
	).rejects.toThrow('not available');
	await expect(
		store.comparisonOrder(api, 'partner', '2026demo'),
	).resolves.toEqual([8033, 114]);
	expect(store.picklistId).toBe('own');
	expect(store.picklist?.teams).toEqual([114, 8033]);
});

test('passes selected custom weights to server, retains missing scores and refuses legacy share', async () => {
	const store = new PicklistsStore();
	const api = { kind: 'api' } as DashboardDataSource;
	const id = JSON.stringify(['form', 1, 'rating', 0, 10, 'team']);
	const customKey = 'custom:' + id;
	analyze.mockResolvedValueOnce([
		{
			teamNumber: 114,
			result: 0,
			hasCompleteScore: false,
			zScoresWeighted: [],
			zScoresUnweighted: [],
			flags: [],
		},
		{
			teamNumber: 8033,
			result: 0,
			zScoresWeighted: [],
			zScoresUnweighted: [],
			flags: [],
		},
	]);
	const ranked = await store.getWeightedRankings(api, { [customKey]: 5 });
	expect(analyze.mock.calls.at(-1)?.[2]).toEqual([{ id, weight: 5 }]);
	expect(ranked.scores[114]).toBeUndefined();
	expect(ranked.scores[8033]).toBe(0);
	expect(ranked.teams).toEqual([8033, 114]);
	store.picklist!.weights = { [customKey]: 5 };
	await expect(store.share(api, 'admin')).rejects.toThrow(
		'local to this device',
	);
});

test('recent titles and icons never render under a different account, team or event', () => {
	const store = new PicklistsStore();
	const user = {
		name: 'Lead',
		email: 'lead@example.com',
		team: 8033,
		teamName: 'Team',
		role: 'admin' as const,
	};
	store.loaded = true;
	store.partition = '8033:lead@example.com';
	store.context = 'api:8033:lead@example.com:2026demo';
	store.activeEventId = '2026demo';
	store.picklists = [
		{
			id: 'private8033',
			name: '8033 list',
			source: 'workspace',
			eventId: '2026demo',
			byline: '',
			teams: [],
			weights: {},
		},
	];
	store.recordOpened('private8033');
	store.setIcon('private8033', 'shield');
	expect(store.visibleRecentPicklists('api', user, '2026demo')).toEqual([
		{ id: 'private8033', name: '8033 list', icon: 'shield' },
	]);
	expect(
		store.visibleRecentPicklists('api', { ...user, team: 8433 }, '2026demo'),
	).toEqual([]);
	expect(
		store.visibleRecentPicklists(
			'api',
			{ ...user, email: 'other@example.com' },
			'2026demo',
		),
	).toEqual([]);
	expect(store.visibleRecentPicklists('api', user, '2026other')).toEqual([]);
	expect(store.visibleRecentPicklists('api', undefined, '2026demo')).toEqual(
		[],
	);
	store.loaded = false;
	expect(store.visibleRecentPicklists('api', user, '2026demo')).toEqual([]);
	store.loaded = true;
	expect(store.visibleRecentPicklists('api', user, '2026demo')[0].icon).toBe(
		'shield',
	);
});

test('local deletion removes its recent entry and icon without touching shared work', () => {
	const store = new PicklistsStore();
	store.partition = 'demo';
	store.picklists[0].source = 'workspace';
	store.recentPicklistIds = ['dcmp-first', 'dcmp-second'];
	store.icons = { 'dcmp-first': 'star', 'dcmp-second': 'shield' };
	expect(store.deleteLocal('dcmp-first')).toBe(false);
	expect(store.deleteLocal('dcmp-second')).toBe(true);
	expect(store.recentPicklistIds).toEqual(['dcmp-first']);
	expect(store.icons).toEqual({ 'dcmp-first': 'star' });
	expect(store.picklists.some((p) => p.id === 'dcmp-first')).toBe(true);
	expect(store.picklists.some((p) => p.id === 'dcmp-second')).toBe(false);
});
