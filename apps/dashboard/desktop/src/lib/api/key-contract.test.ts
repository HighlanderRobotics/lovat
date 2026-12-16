import { afterEach, describe, expect, it, vi } from 'vitest';
import { lovatAPI, type ApiResponse } from '#lib/api/client.ts';
import { getApiKeys } from '#lib/api/endpoints.ts';
afterEach(() => vi.restoreAllMocks());
function response(value: unknown): ApiResponse {
	return {
		status: 200,
		ok: true,
		body: JSON.stringify(value),
		headers: new Headers(),
		json: <T>() => value as T,
	};
}
describe('API key list contract', () => {
	it('accepts the array returned by Rohan’s API branch', async () => {
		const rows = [{ uuid: 'one', name: 'Integration', calls: 0 }];
		vi.spyOn(lovatAPI, 'get').mockResolvedValue(response(rows));
		expect(await getApiKeys()).toEqual(rows);
		expect(lovatAPI.get).toHaveBeenCalledWith('/v1/manager/apikey');
	});
	it('retains compatibility with the deployed wrapped response', async () => {
		const rows = [{ uuid: 'one', name: 'Integration', calls: 0 }];
		vi.spyOn(lovatAPI, 'get').mockResolvedValue(response({ apiKeys: rows }));
		expect(await getApiKeys()).toEqual(rows);
	});
});
