import {
	createMockDataSource,
	mockScenarios,
	type MockDataSource,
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
		scenario: mockScenarios.includes(scenario as MockScenario)
			? (scenario as MockScenario)
			: 'success',
		latencyMs: Number.isFinite(latency) && latency > 0 ? latency : 0,
	};
}

export function defaultDataSource(): MockDataSource {
	return createMockDataSource(
		typeof location === 'undefined'
			? {}
			: mockOptionsFromSearch(location.search),
	);
}
