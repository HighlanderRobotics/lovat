import { SignInRequiredError, type LoginOptions } from './errors.ts';
import type { Auth0Client } from '@auth0/auth0-spa-js';
import {
	appVersion,
	authScopes,
	defaultApiBase,
	webAuth,
} from '#lib/config.ts';

import { createV2WebAuth } from './web-v2.ts';

const useV2 = import.meta.env.LOVAT_SANDBOX_APP_V2 === '1';
const stagingApiOrigin = 'https://lovat-server-staging.up.railway.app';
if (useV2 && defaultApiBase.replace(/\/$/, '') !== stagingApiOrigin)
	throw new Error('App API browser login is available only on staging.');
const v2 = useV2
	? createV2WebAuth(
			{ ...webAuth, sandboxApiOrigin: stagingApiOrigin },
			appVersion,
		)
	: undefined;

let clientPromise: Promise<Auth0Client> | null = null;

function client(): Promise<Auth0Client> {
	clientPromise ??= import('@auth0/auth0-spa-js').then(
		async ({ createAuth0Client }) => {
			const auth0 = await createAuth0Client({
				domain: webAuth.domain,
				clientId: webAuth.clientId,
				cacheLocation: 'localstorage',
				useRefreshTokens: true,
				authorizationParams: {
					audience: webAuth.audience,
					scope: authScopes,
					redirect_uri: window.location.origin,
				},
			});
			// Complete a redirect login if Auth0 sent us back with a code.
			const params = new URLSearchParams(window.location.search);
			if (params.has('code') && params.has('state')) {
				try {
					await auth0.handleRedirectCallback();
				} finally {
					window.history.replaceState(
						{},
						document.title,
						window.location.pathname,
					);
				}
			}
			return auth0;
		},
	);
	return clientPromise;
}

let loginInFlight: Promise<void> | null = null;

export async function login(options: LoginOptions = {}): Promise<void> {
	if (v2) return v2.login(options);
	const auth0 = await client();
	loginInFlight ??= auth0
		.loginWithPopup({
			authorizationParams: {
				audience: webAuth.audience,
				scope: authScopes,
				...(options.screenHint ? { screen_hint: options.screenHint } : {}),
			},
		})
		.catch(async (error: unknown) => {
			// Browsers that block the popup fall back to a full-page redirect.
			if (
				error &&
				typeof error === 'object' &&
				'error' in error &&
				error.error === 'popup_open'
			) {
				await auth0.loginWithRedirect({
					authorizationParams: options.screenHint
						? { screen_hint: options.screenHint }
						: {},
				});
				return;
			}
			throw error;
		})
		.finally(() => {
			loginInFlight = null;
		});
	return loginInFlight;
}

export async function getAccessToken(): Promise<string> {
	if (v2) return v2.getAccessToken();
	const auth0 = await client();
	try {
		return (await auth0.getTokenSilently()) as string;
	} catch {
		throw new SignInRequiredError();
	}
}

export async function isAuthenticated(): Promise<boolean> {
	if (v2) return v2.isAuthenticated();
	return (await client()).isAuthenticated();
}

export async function logout(): Promise<void> {
	if (v2) return v2.logout();
	const auth0 = await client();
	await auth0.logout({ logoutParams: { returnTo: window.location.origin } });
}
