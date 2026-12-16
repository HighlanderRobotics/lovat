import { afterEach, it, expect, vi } from 'vitest';
import { LovatAPI } from './client.ts';
afterEach(() => vi.unstubAllGlobals());
it('limits parallel lookup reads to three so six-section lookups do not overload the API', async () => {
	let active = 0,
		max = 0;
	const releases: (() => void)[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => {
			active++;
			max = Math.max(max, active);
			await new Promise<void>((resolve) => releases.push(resolve));
			active--;
			return new Response('{}');
		}),
	);
	const api = new LovatAPI('https://api.example', false, async () => 'token');
	const reads = Array.from({ length: 6 }, (_, i) => api.get('/lookup/' + i));
	await vi.waitFor(() => expect(releases).toHaveLength(3));
	releases.splice(0).forEach((resolve) => resolve());
	await vi.waitFor(() => expect(releases).toHaveLength(3));
	releases.splice(0).forEach((resolve) => resolve());
	await Promise.all(reads);
	expect(max).toBe(3);
});
it('retries a temporary busy response on safe reads only', async () => {
	const fetch = vi
		.fn()
		.mockResolvedValueOnce(new Response('{}', { status: 503 }))
		.mockResolvedValue(new Response('{}'));
	vi.stubGlobal('fetch', fetch);
	const api = new LovatAPI('https://api.example', false, async () => 'token');
	expect((await api.get('/lookup')).status).toBe(200);
	expect(fetch).toHaveBeenCalledTimes(2);
	fetch.mockReset().mockResolvedValue(new Response('{}', { status: 503 }));
	expect((await api.post('/write', {})).status).toBe(503);
	expect(fetch).toHaveBeenCalledTimes(1);
});
