import type { LoginOptions } from './errors.ts';
import {
	browserLogin,
	dashboardLogin,
	type DashboardLogin,
} from '@lovat/dashboard-core';
import { defaultApiBase, operatingSystem, isTauri } from '#lib/config.ts';

type AuthModule = typeof import('./web');

let modulePromise: Promise<AuthModule> | null = null;

function impl(): Promise<AuthModule> {
	modulePromise ??= isTauri ? import('./native') : import('./web');
	return modulePromise;
}

export const loginPilot = import.meta.env.LOVAT_AUTH_DASHBOARD === '1';
const base = defaultApiBase.replace(/\/$/, '');
const pilot = isTauri
	? dashboardLogin({
			api: base,
			platform: operatingSystem(),
			random: () =>
				Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
					b.toString(16).padStart(2, '0'),
				).join(''),
			hash: async (value) =>
				Array.from(
					new Uint8Array(
						await crypto.subtle.digest(
							'SHA-256',
							new TextEncoder().encode(value),
						),
					),
					(b) => b.toString(16).padStart(2, '0'),
				).join(''),
			open: async (url, state) =>
				(await import('./native')).authorize(url, state),
			send: async (url, init) =>
				(await import('@tauri-apps/plugin-http')).fetch(url, init),
		})
	: browserLogin(base);

export const auth = {
	signIn: async (input: DashboardLogin) => {
		if (!loginPilot) throw Error('Login unavailable.');
		return pilot.login(input);
	},
	login: async (options?: LoginOptions) => (await impl()).login(options),
	logout: async () => (loginPilot ? pilot.clear() : (await impl()).logout()),
	getAccessToken: async () => {
		if (!loginPilot) return (await impl()).getAccessToken();
		const active = await pilot.session();
		if (!active) throw new (await import('./errors.ts')).SignInRequiredError();
		return active.accessToken;
	},
	isAuthenticated: async () =>
		loginPilot
			? Boolean(await pilot.session())
			: (await impl()).isAuthenticated(),
};
