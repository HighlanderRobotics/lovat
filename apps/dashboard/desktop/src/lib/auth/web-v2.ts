import { parseEnvelope } from '#lib/contracts/http.ts';
import { SignInRequiredError, type LoginOptions } from './errors.ts';
import type { WebAuthConfig } from '#lib/config.ts';

const transactionKey = 'lovat.v2.pkce';
const pendingMs = 5 * 60_000;
const encode = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replace(/=+$/, '');
const secret = () => encode(crypto.getRandomValues(new Uint8Array(32)));

type Transaction = {
	state: string;
	verifier: string;
	challengeId: string;
	installationId: string;
	expires: number;
};
type Session = { access: string; binding: string; expires: number };

export function createV2WebAuth(config: WebAuthConfig, appVersion: string) {
	const apiOrigin = config.sandboxApiOrigin;
	if (!apiOrigin)
		throw new Error(
			'App API browser login requires the sandbox configuration.',
		);
	const issuer = 'https://' + config.domain;
	let session: Session | undefined;
	let completing: Promise<void> | undefined;

	async function request(path: string, options: RequestInit = {}) {
		return fetch(apiOrigin + '/v2/app' + path, {
			...options,
			credentials: 'omit',
			redirect: 'error',
			signal: AbortSignal.timeout(15_000),
		});
	}

	async function appData(response: Response) {
		if (!response.ok)
			throw new Error('App API sign-in failed (' + response.status + ').');
		return parseEnvelope(await response.json()).data as Record<string, unknown>;
	}

	async function complete() {
		const callback = new URL(window.location.href);
		const code = callback.searchParams.get('code');
		const error = callback.searchParams.get('error');
		if (!code && !error) return;
		const stored = sessionStorage.getItem(transactionKey);
		sessionStorage.removeItem(transactionKey);
		window.history.replaceState({}, document.title, callback.pathname);
		if (!stored || error || !code) throw new SignInRequiredError();
		const transaction = JSON.parse(stored) as Transaction;
		if (
			callback.searchParams.get('state') !== transaction.state ||
			transaction.expires <= Date.now()
		)
			throw new SignInRequiredError();

		const exchanged = await fetch(issuer + '/oauth/token', {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				grant_type: 'authorization_code',
				client_id: config.clientId,
				code_verifier: transaction.verifier,
				code,
				redirect_uri: window.location.origin,
			}),
			credentials: 'omit',
			redirect: 'error',
			signal: AbortSignal.timeout(15_000),
		});
		if (!exchanged.ok) throw new SignInRequiredError();
		const { access_token, id_token, expires_in } = await exchanged.json();
		if (
			typeof access_token !== 'string' ||
			typeof id_token !== 'string' ||
			typeof expires_in !== 'number' ||
			!Number.isFinite(expires_in) ||
			expires_in <= 0
		)
			throw new SignInRequiredError();
		const registered = await appData(
			await request('/auth/sessions', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: 'Bearer ' + access_token,
					'Idempotency-Key': crypto.randomUUID(),
				},
				body: JSON.stringify({
					challengeId: transaction.challengeId,
					idToken: id_token,
					installation: {
						id: transaction.installationId,
						platform: 'web',
						appVersion,
					},
				}),
			}),
		);
		if (typeof registered.sessionToken !== 'string')
			throw new SignInRequiredError();
		const candidate = {
			access: access_token,
			binding: registered.sessionToken,
			expires: Date.now() + expires_in * 1000,
		};
		const bootstrap = await appData(
			await request('/auth/bootstrap?clientSchemaVersion=2', {
				headers: headers(candidate),
			}),
		);
		if (typeof bootstrap.accountState !== 'string')
			throw new SignInRequiredError();
		session = candidate;
	}

	const headers = (authenticated: Session) => ({
		Authorization: 'Bearer ' + authenticated.access,
		'X-Lovat-Session': authenticated.binding,
	});
	const finish = () => (completing ??= complete());

	return {
		async login(options: LoginOptions = {}) {
			const verifier = secret();
			const state = secret();
			const installationId = crypto.randomUUID();
			const response = await appData(
				await request('/auth/challenges', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ clientId: config.clientId, installationId }),
				}),
			);
			if (
				typeof response.challengeId !== 'string' ||
				typeof response.nonce !== 'string'
			)
				throw new SignInRequiredError();
			const codeChallenge = encode(
				new Uint8Array(
					await crypto.subtle.digest(
						'SHA-256',
						new TextEncoder().encode(verifier),
					),
				),
			);
			sessionStorage.setItem(
				transactionKey,
				JSON.stringify({
					state,
					verifier,
					installationId,
					challengeId: response.challengeId,
					expires: Date.now() + pendingMs,
				} satisfies Transaction),
			);
			const authorize = new URL(issuer + '/authorize');
			authorize.search = new URLSearchParams({
				client_id: config.clientId,
				audience: config.audience,
				scope: 'openid profile email',
				response_type: 'code',
				response_mode: 'query',
				redirect_uri: window.location.origin,
				code_challenge: codeChallenge,
				code_challenge_method: 'S256',
				state,
				nonce: response.nonce,
				max_age: '0',
				...(options.screenHint ? { screen_hint: options.screenHint } : {}),
			}).toString();
			window.location.assign(authorize.href);
		},
		async isAuthenticated() {
			await finish();
			return !!session && session.expires > Date.now();
		},
		async getAccessToken() {
			await finish();
			if (!session || session.expires <= Date.now())
				throw new SignInRequiredError();
			return session.access;
		},
		async logout() {
			const authenticated = session;
			session = undefined;
			sessionStorage.removeItem(transactionKey);
			if (authenticated) {
				await request('/auth/logout', {
					method: 'POST',
					headers: {
						...headers(authenticated),
						'Content-Type': 'application/json',
						'Idempotency-Key': crypto.randomUUID(),
					},
					body: JSON.stringify({ providerLogout: false }),
				}).catch(() => {});
			}
			const target = new URL(issuer + '/v2/logout');
			target.search = new URLSearchParams({
				client_id: config.clientId,
				returnTo: window.location.origin,
			}).toString();
			window.location.assign(target.href);
		},
	};
}
