import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
	credentials: null as null | Record<string, unknown>,
	authorize: vi.fn(),
	fetch: vi.fn(),
}));
vi.mock('#lib/config.ts', () => ({
	authScopes: 'openid profile email offline_access',
	nativeClientId: 'native-client',
	nativeScheme: 'com.frc8033.lovatdashboard',
	operatingSystem: () => 'ios',
	productionAuth0Audience: 'https://api.lovat.app',
	productionAuth0Domain: 'lovat.us.auth0.com',
}));
vi.mock('@tauri-apps/plugin-store', () => ({
	load: async () => ({
		get: async () => mocks.credentials,
		set: async (_key: string, value: Record<string, unknown>) => {
			mocks.credentials = value;
		},
		delete: async () => {
			mocks.credentials = null;
		},
		save: async () => {},
	}),
}));
vi.mock('@tauri-apps/api/core', () => ({ invoke: mocks.authorize }));
vi.mock('@tauri-apps/plugin-http', () => ({ fetch: mocks.fetch }));
beforeEach(() => {
	vi.resetModules();
	mocks.credentials = null;
	mocks.authorize.mockReset();
	mocks.fetch.mockReset();
	mocks.authorize.mockImplementation(
		async (_name: string, args: { url: string }) =>
			`com.frc8033.lovatdashboard://callback?code=demo-code&state=${new URL(args.url).searchParams.get('state')}`,
	);
	mocks.fetch.mockResolvedValue(
		new Response(
			JSON.stringify({
				access_token: 'demo-access',
				refresh_token: 'demo-refresh',
				expires_in: 86400,
			}),
		),
	);
});
describe('native sign-in ownership', () => {
	it('does not open a login sheet from an unauthenticated API request', async () => {
		const auth = await import('./native.ts');
		await expect(auth.getAccessToken()).rejects.toMatchObject({
			name: 'SignInRequiredError',
		});
		expect(mocks.authorize).not.toHaveBeenCalled();
	});
	it('coalesces explicit sign-ins and reuses their credentials for subsequent requests', async () => {
		const auth = await import('./native.ts');
		await Promise.all([auth.login(), auth.login()]);
		expect(mocks.authorize).toHaveBeenCalledTimes(1);
		expect(await auth.getAccessToken()).toBe('demo-access');
		expect(await auth.getAccessToken()).toBe('demo-access');
		expect(mocks.authorize).toHaveBeenCalledTimes(1);
	});
	it('shares one silent refresh across concurrent expired-token requests', async () => {
		mocks.credentials = {
			accessToken: 'old',
			refreshToken: 'refresh',
			expiresAt: 0,
		};
		const auth = await import('./native.ts');
		expect(
			await Promise.all([auth.getAccessToken(), auth.getAccessToken()]),
		).toEqual(['demo-access', 'demo-access']);
		expect(mocks.fetch).toHaveBeenCalledTimes(1);
		expect(mocks.authorize).not.toHaveBeenCalled();
	});
	it('does not reopen sign-in after a rejected refresh', async () => {
		mocks.credentials = {
			accessToken: 'old',
			refreshToken: 'refresh',
			expiresAt: 0,
		};
		mocks.fetch.mockResolvedValue(
			new Response(
				JSON.stringify({
					error: 'invalid_grant',
					error_description: 'Refresh token expired',
				}),
				{ status: 401 },
			),
		);
		const auth = await import('./native.ts');
		await expect(auth.getAccessToken()).rejects.toMatchObject({
			name: 'SignInRequiredError',
		});
		expect(mocks.authorize).not.toHaveBeenCalled();
	});
	it('uses signup only when Create an account is requested', async () => {
		const auth = await import('./native.ts');
		await auth.login({ screenHint: 'signup' });
		expect(
			new URL(mocks.authorize.mock.calls[0][1].url).searchParams.get(
				'screen_hint',
			),
		).toBe('signup');
	});
});
