import { afterEach, expect, it, vi } from 'vitest';
import { LovatAPI } from './client.ts';
afterEach(() => vi.unstubAllGlobals());
it('keeps browser API requests within the rewrite CORS header contract', async () => {
	const fetch = vi.fn(async () => new Response('{}', { status: 200 }));
	vi.stubGlobal('fetch', fetch);
	const api = new LovatAPI(
		'https://staging.example',
		false,
		async () => 'demo-token',
	);
	await api.get('/v1/manager/profile');
	await api.post('/v1/manager/onboarding/username', { username: 'Demo' });
	const calls = fetch.mock.calls as unknown as [string, RequestInit][];
	expect(calls).toHaveLength(2);
	for (const [, init] of calls) {
		const headers = init.headers as Record<string, string>;
		expect(headers.Authorization).toBe('Bearer demo-token');
		expect(
			Object.keys(headers).every((key) =>
				['Authorization', 'Content-Type'].includes(key),
			),
		).toBe(true);
	}
	expect((calls[1][1].headers as Record<string, string>)['Content-Type']).toBe(
		'application/json',
	);
});
