import { afterEach, expect, it, vi } from 'vitest';
import { lovatAPI, type ApiResponse } from './client.ts';
import { breakdownMetricsQuery, categoryMetricsQuery } from './endpoints.ts';

afterEach(() => vi.restoreAllMocks());

function response(body: string): ApiResponse {
	return { status: 200, ok: true, body, headers: new Headers(), json: <T>() => JSON.parse(body) as T };
}

for (const query of [categoryMetricsQuery, breakdownMetricsQuery]) {
	it.each(['NO_DATA_FOR_TEAM', '"NO_DATA_FOR_TEAM"'])('accepts the no-data response %s', async (body) => {
		vi.spyOn(lovatAPI, 'get').mockResolvedValue(response(body));
		await expect(query(254).fn()).resolves.toEqual({});
	});

	it('rejects an unknown team with a readable error', async () => {
		vi.spyOn(lovatAPI, 'get').mockResolvedValue(response('TEAM_DOES_NOT_EXIST'));
		await expect(query(254).fn()).rejects.toThrow('Team does not exist.');
	});
}
