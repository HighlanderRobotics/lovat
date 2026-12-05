import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const sdk = vi.hoisted(() => ({
	getTokenSilently: vi.fn(),
	loginWithPopup: vi.fn(),
	loginWithRedirect: vi.fn(),
	isAuthenticated: vi.fn(),
}));
vi.mock('@auth0/auth0-spa-js', () => ({ createAuth0Client: async () => sdk }));
vi.mock('#lib/config.ts', () => ({
	authScopes: 'openid profile email',
	webAuth: { domain: 'auth.example', clientId: 'web-client', audience: 'api' },
}));
beforeEach(() => {
	vi.resetModules();
	vi.stubGlobal('window', {
		location: {
			origin: 'https://dashboard.example',
			search: '',
			pathname: '/',
		},
	});
	Object.values(sdk).forEach((mock) => mock.mockReset());
	sdk.loginWithPopup.mockResolvedValue(undefined);
	sdk.loginWithRedirect.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());
describe('browser sign-in ownership', () => {
	it('never opens an interactive prompt from a failed silent token read', async () => {
		sdk.getTokenSilently.mockRejectedValue(new Error('login_required'));
		const auth = await import('./web.ts');
		await expect(auth.getAccessToken()).rejects.toMatchObject({
			name: 'SignInRequiredError',
		});
		expect(sdk.loginWithPopup).not.toHaveBeenCalled();
		expect(sdk.loginWithRedirect).not.toHaveBeenCalled();
	});
	it('does not turn a cancelled popup into a second redirect login', async () => {
		sdk.loginWithPopup.mockRejectedValue(
			Object.assign(new Error('Popup closed'), { error: 'cancelled' }),
		);
		const auth = await import('./web.ts');
		await expect(auth.login()).rejects.toThrow('Popup closed');
		expect(sdk.loginWithRedirect).not.toHaveBeenCalled();
	});
	it('falls back once only if opening a popup is blocked', async () => {
		sdk.loginWithPopup.mockRejectedValue(
			Object.assign(new Error('Unable to open popup'), { error: 'popup_open' }),
		);
		const auth = await import('./web.ts');
		await auth.login({ screenHint: 'signup' });
		expect(sdk.loginWithPopup).toHaveBeenCalledTimes(1);
		expect(sdk.loginWithRedirect).toHaveBeenCalledExactlyOnceWith({
			authorizationParams: { screen_hint: 'signup' },
		});
	});
});
