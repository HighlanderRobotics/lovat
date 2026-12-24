import { createHash, randomBytes } from 'node:crypto';
import { error, type Cookies } from '@sveltejs/kit';
import * as oidc from 'openid-client';
import { z } from 'zod';
import { blogAuthConfig } from './config';
import { blogDb } from './store';

const sessionLifetime = 8 * 60 * 60;
const transactionLifetime = 10 * 60;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
type AuthConfig = NonNullable<ReturnType<typeof blogAuthConfig>>;

const loginTransaction = z.object({
	state: z.string(),
	nonce: z.string(),
	verifier: z.string(),
	destination: z.string()
});

let discovery: Promise<oidc.Configuration> | undefined;

function provider(config: AuthConfig) {
	return (discovery ??= oidc
		.discovery(
			config.issuer,
			config.clientId,
			{ id_token_signed_response_alg: 'RS256' },
			oidc.ClientSecretPost(config.clientSecret),
			{ execute: [oidc.enableNonRepudiationChecks], timeout: 5 }
		)
		.catch((err: unknown) => {
			discovery = undefined;
			throw err;
		}));
}

function cookieNames(config: AuthConfig) {
	const prefix = config.secure ? '__Host-' : '';
	return { session: `${prefix}lovat-blog`, login: `${prefix}lovat-blog-login` };
}

function cookieOptions(config: AuthConfig) {
	return { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: config.secure };
}

export function blogDestination(value: unknown) {
	if (typeof value === 'string' && /^\/blog(?:\/[a-z0-9]+(?:-[a-z0-9]+)*){0,2}$/.test(value)) {
		return value;
	}
	return '/blog';
}

export function requireBlogAuth(url: URL) {
	const config = blogAuthConfig();
	if (!config || url.origin !== config.origin) {
		error(503, 'Blog sign-in is unavailable.');
	}
	return config;
}

export async function startLogin(config: AuthConfig, cookies: Cookies, destination: string) {
	const state = oidc.randomState();
	const nonce = oidc.randomNonce();
	const verifier = oidc.randomPKCECodeVerifier();
	const authorization = oidc.buildAuthorizationUrl(await provider(config), {
		redirect_uri: `${config.origin}/blog/auth/callback`,
		scope: 'openid',
		response_type: 'code',
		state,
		nonce,
		code_challenge_method: 'S256',
		code_challenge: await oidc.calculatePKCECodeChallenge(verifier)
	});

	cookies.set(cookieNames(config).login, JSON.stringify({ state, nonce, verifier, destination }), {
		...cookieOptions(config),
		maxAge: transactionLifetime
	});
	return authorization.href;
}

export async function finishLogin(config: AuthConfig, cookies: Cookies, url: URL) {
	const { login, session } = cookieNames(config);
	const transaction = cookies.get(login);
	cookies.delete(login, cookieOptions(config));
	if (!transaction || cookies.get(session)) {
		error(400, 'This sign-in has expired. Return to the blog and try again.');
	}

	const pending = loginTransaction.safeParse(JSON.parse(transaction));
	if (!pending.success) {
		error(400, 'This sign-in has expired. Return to the blog and try again.');
	}

	const tokens = await oidc.authorizationCodeGrant(await provider(config), url, {
		pkceCodeVerifier: pending.data.verifier,
		expectedState: pending.data.state,
		expectedNonce: pending.data.nonce,
		idTokenExpected: true
	});
	const subject = tokens.claims()?.sub;
	if (!subject) {
		error(400, 'The account could not be verified.');
	}

	const token = randomBytes(32).toString('base64url');
	const accountKey = digest(`${config.issuer.href}\0${subject}`);
	await blogDb()`
		WITH expired AS (DELETE FROM blog_sessions WHERE expires_at <= now())
		INSERT INTO blog_sessions (token_hash, account_key, expires_at)
		VALUES (${digest(token)}, ${accountKey}, now() + ${sessionLifetime} * interval '1 second')
	`;
	cookies.set(session, token, { ...cookieOptions(config), maxAge: sessionLifetime });
	return blogDestination(pending.data.destination);
}

export async function blogViewer(cookies: Cookies) {
	const config = blogAuthConfig();
	if (!config) {
		return null;
	}

	const token = cookies.get(cookieNames(config).session);
	if (!token) {
		return null;
	}
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
		cookies.delete(cookieNames(config).session, cookieOptions(config));
		return null;
	}

	const [session] = await blogDb()<{ account_key: string }[]>`
		SELECT account_key FROM blog_sessions WHERE token_hash = ${digest(token)} AND expires_at > now()
	`;
	if (!session) {
		cookies.delete(cookieNames(config).session, cookieOptions(config));
		return null;
	}

	return {
		accountKey: session.account_key,
		isEditor: config.editorSubjects.some(
			(subject) => subject && digest(`${config.issuer.href}\0${subject}`) === session.account_key
		)
	};
}

export async function requireEditor(cookies: Cookies) {
	const viewer = await blogViewer(cookies);
	if (!viewer?.isEditor) {
		error(403, 'Blog editor access is required.');
	}
	return viewer;
}

export async function signOut(config: AuthConfig, cookies: Cookies) {
	const { session, login } = cookieNames(config);
	const token = cookies.get(session);
	if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
		await blogDb()`DELETE FROM blog_sessions WHERE token_hash = ${digest(token)}`;
	}
	cookies.delete(session, cookieOptions(config));
	cookies.delete(login, cookieOptions(config));
}
