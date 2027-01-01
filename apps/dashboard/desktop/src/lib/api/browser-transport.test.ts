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

it('bootstraps a missing team context for reads without replaying writes', async () => {
	const requests: [string, string, string | undefined][] = [];
	vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
		const path = new URL(url).pathname;
		const scope = (init.headers as Record<string, string>)['X-Lovat-Team-Context'];
		requests.push([path, init.method ?? 'GET', scope]);
		if (path === '/v1/manager/profile')
			return Response.json({ teamContext: '8033:1' });
		return scope === '8033:1'
			? Response.json({ ok: true })
			: Response.json({ code: 'TEAM_CONTEXT_CHANGED' }, { status: 409 });
	}));
	const api = new LovatAPI('https://staging.example', false, async () => 'demo-token');
	expect((await api.post('/v1/manager/team-switch', { teamNumber: 8433 })).status).toBe(409);
	expect(requests).toHaveLength(1);
	expect((await api.get('/v1/manager/picklists')).status).toBe(200);
	expect(requests.slice(1)).toEqual([
		['/v1/manager/picklists', 'GET', undefined],
		['/v1/manager/profile', 'GET', undefined],
		['/v1/manager/picklists', 'GET', '8033:1'],
	]);
});
