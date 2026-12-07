import { afterEach, expect, test, vi } from 'vitest';
import { createV2WebAuth } from './web-v2.ts';

const origin = 'https://dashboard.example.test';
const config = {
	domain: 'login.example.test',
	clientId: 'sandbox-client',
	audience: 'https://api.example.test',
	sandboxApiOrigin: 'https://api.example.test',
};
const body = (data: Record<string, unknown>) =>
	Response.json({
		data,
		meta: { schemaVersion: 2, generatedAt: '2026-12-06T12:00:00.000Z' },
	});

function setup() {
	const storage = new Map<string, string>();
	const location = { href: origin + '/onboarding', origin, assign: vi.fn() };
	const fetchMock = vi.fn<typeof fetch>();
	vi.stubGlobal('window', { location, history: { replaceState: vi.fn() } });
	vi.stubGlobal('document', { title: 'Dashboard' });
	vi.stubGlobal('sessionStorage', {
		getItem: (key: string) => storage.get(key) ?? null,
		setItem: (key: string, value: string) => storage.set(key, value),
		removeItem: (key: string) => storage.delete(key),
	});
	vi.stubGlobal('fetch', fetchMock);
	return { storage, location, fetchMock };
}

afterEach(() => vi.unstubAllGlobals());

test('registers a challenge-bound session and requires an authenticated bootstrap', async () => {
	const { storage, location, fetchMock } = setup();
	fetchMock
		.mockResolvedValueOnce(
			body({ challengeId: 'challenge', nonce: 'server-nonce' }),
		)
		.mockResolvedValueOnce(
			Response.json({
				access_token: 'access',
				id_token: 'identity',
				expires_in: 60,
			}),
		)
		.mockResolvedValueOnce(body({ sessionToken: 'opaque-binding' }))
		.mockResolvedValueOnce(body({ accountState: 'ready' }));
	await createV2WebAuth(config, '26.0.4').login();
	const authorize = new URL(location.assign.mock.calls[0][0]);
	expect(authorize.origin).toBe('https://login.example.test');
	expect(authorize.searchParams.get('nonce')).toBe('server-nonce');
	expect(authorize.searchParams.get('max_age')).toBe('0');
	expect(authorize.searchParams.get('code_challenge_method')).toBe('S256');
	location.href =
		origin + '/?code=fixture-code&state=' + authorize.searchParams.get('state');
	const session = createV2WebAuth(config, '26.0.4');
	expect(await session.isAuthenticated()).toBe(true);
	expect(await session.getAccessToken()).toBe('access');
	const registration = fetchMock.mock.calls[2];
	expect(JSON.parse(String(registration[1]?.body))).toMatchObject({
		challengeId: 'challenge',
		idToken: 'identity',
		installation: { platform: 'web' },
	});
	expect(fetchMock.mock.calls[3][1]?.headers).toMatchObject({
		Authorization: 'Bearer access',
		'X-Lovat-Session': 'opaque-binding',
	});
	expect(storage.size).toBe(0);
});

test('rejects a callback with a different state before exchanging a code', async () => {
	const { location, fetchMock } = setup();
	fetchMock.mockResolvedValueOnce(
		body({ challengeId: 'challenge', nonce: 'server-nonce' }),
	);
	await createV2WebAuth(config, '26.0.4').login();
	location.href = origin + '/?code=fixture-code&state=wrong';
	await expect(
		createV2WebAuth(config, '26.0.4').isAuthenticated(),
	).rejects.toThrow();
	expect(fetchMock).toHaveBeenCalledTimes(1);
});
