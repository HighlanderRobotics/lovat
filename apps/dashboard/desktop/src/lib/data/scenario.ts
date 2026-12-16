import type { DashboardDataSource } from '#lib/data/source.ts';
import { createApiDataSource } from '#lib/data/api/source.ts';
import {
	createMockDataSource,
	mockScenarios,
	type MockOptions,
	type MockScenario,
} from '#lib/data/mock/source.ts';

/**
 * Development-only mock controls: `?scenario=empty|failure` and `?latency=<ms>`.
 * Read once when the session starts; reload the page to switch scenarios.
 */
export function mockOptionsFromSearch(search: string): MockOptions {
	const params = new URLSearchParams(search);
	const scenario = params.get('scenario');
	const latency = Number(params.get('latency'));
	return {
		...(params.get('role') === 'member' ? { role: 'member' as const } : {}),
		scenario: mockScenarios.includes(scenario as MockScenario)
			? (scenario as MockScenario)
			: 'success',
		latencyMs: Number.isFinite(latency) && latency > 0 ? latency : 0,
	};
}

/**
 * The mock build (`build:mock`) uses the offline mock; every other build reads
 * the signed-in team's data from Lovat.
 */
export function defaultDataSource(): DashboardDataSource {
	if (
		import.meta.env.VITE_DASHBOARD_MOCK !== 'true' &&
		typeof location !== 'undefined'
	)
		return createApiDataSource();
	return createMockDataSource(
		typeof location === 'undefined'
			? {}
			: mockOptionsFromSearch(location.search),
	);
}
