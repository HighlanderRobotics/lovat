import { SignInRequiredError } from '#lib/auth/errors.ts';
import { rememberPitPreview } from '#lib/auth/pitPreviewReturn.ts';
import { auth } from '#lib/auth/index.ts';
import { appVersion, buildNumber, defaultApiBase, isTauri, operatingSystem, webAuth } from '#lib/config.ts';
import { prefs } from '#lib/storage.ts';
import { ResponseCache } from './cache';
import { queryCache } from './query.svelte';

export class LovatAPIException extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'LovatAPIException';
	}
}

export interface ApiError {
	code?: string;
	message?: string;
}

/** Accept shared JSON errors and plain-text errors from older servers. */
export function apiErrorFromBody(body: string | null | undefined): ApiError {
	if (body == null) return {};
	try {
		const value = JSON.parse(body);
		if (value && typeof value === 'object' && !Array.isArray(value)) {
			const message = value.displayError ?? value.message ?? value.error;
			return {
				code: typeof value.code === 'string' ? value.code : undefined,
				message: typeof message === 'string' ? message : undefined,
			};
		}
	} catch {
		return { message: body };
	}
	return {};
}

export interface ApiResponse {
	status: number;
	body: string;
	headers: Headers;
	ok: boolean;
	json<T = unknown>(): T;
}

type Query = Record<string, string | number | boolean | null | undefined>;
type Fetch = typeof globalThis.fetch;

function toResponse(status: number, body: string, headers: Headers): ApiResponse {
	return {
		status,
		body,
		headers,
		ok: status >= 200 && status < 300,
		json<T>() {
			return JSON.parse(body) as T;
		},
	};
}

/** Throw the server's display error when present, else `fallback`. */
export function raise(response: ApiResponse, fallback: string): never {
	const message = apiErrorFromBody(response.body).message;
	throw new LovatAPIException(message && message.length < 500 ? message : fallback);
}

export class LovatAPI {
	readonly cache = new ResponseCache();
	private _baseUrl: string;
	private lastToken: string | null = null;
	private hasCacheIdentity = false;
	private cacheGeneration = 0;
	private teamContext?: string;
	private switchingTeam = false;
	private fetchImpl: Promise<Fetch> | null = null;
	private activeReads = 0;
	private readWaiters: (() => void)[] = [];
	private async limitedRead(fetch: Fetch, url: string, init: RequestInit): Promise<Response> {
		await new Promise<void>((resolve) => {
			if (this.activeReads < 3) {
				this.activeReads++;
				resolve();
			} else this.readWaiters.push(resolve);
		});
		try {
			for (let attempt = 0; ; attempt++) {
				const response = await fetch(url, init);
				if (![502, 503, 504].includes(response.status) || attempt >= 2) return response;
				await response.body?.cancel();
				await new Promise((resolve) => setTimeout(resolve, 200 * 2 ** attempt));
			}
		} finally {
			const next = this.readWaiters.shift();
			if (next) next();
			else this.activeReads--;
		}
	}

	constructor(
		baseUrl: string,
		readonly isBaseUrlLocked = false,
		private tokenProvider: () => Promise<string | null> = () => auth.getAccessToken()
	) {
		this._baseUrl = baseUrl;
	}

	get baseUrl() {
		return this._baseUrl;
	}

	set baseUrl(value: string) {
		if (this.isBaseUrlLocked || value === this._baseUrl) return;
		this._baseUrl = value;
		this.invalidateCache();
		this.cache.flush();
	}

	setTeamContext(next: string | undefined) {
		if (this.teamContext === next) return;
		const previous = this.teamContext;
		this.teamContext = next;
		this.invalidateCache();
		this.cache.flush();
		if (previous !== undefined && this === lovatAPI) this.reloadTeam();
	}

	reloadTeam() {
		this.switchingTeam = true;
		this.invalidateCache();
		this.cache.flush();
		if (this === lovatAPI) {
			for (const key of ['tournament', 'tournament_localized', 'tournament_week']) prefs.remove(key);
			if (typeof location !== 'undefined') location.replace('/dashboard/home');
		}
	}

	private checkTeamResponse(response: ApiResponse, context: string | undefined) {
		if (response.status === 409 && apiErrorFromBody(response.body).code === 'TEAM_CONTEXT_CHANGED' && context !== undefined) this.reloadTeam();
		return response;
	}

	private invalidateCache() {
		this.cacheGeneration++;
		this.cache.clear();
		queryCache.clearAll();
	}

	/** Native requests use Rust, but the server still validates Tauri's Origin. */
	private fetcher(): Promise<Fetch> {
		this.fetchImpl ??= isTauri
			? import('@tauri-apps/plugin-http').then((m) => m.fetch as Fetch)
			: Promise.resolve(globalThis.fetch.bind(globalThis));
		return this.fetchImpl;
	}

	url(path: string, query?: Query) {
		const url = new URL(this.baseUrl + path);
		if (query) {
			for (const [key, value] of Object.entries(query)) {
				if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
			}
		}
		return url.toString();
	}

	private async headers(jsonBody = false, context = this.teamContext): Promise<Record<string, string>> {
		const token = await this.tokenProvider().catch((error) => {
			if (error instanceof SignInRequiredError && this === lovatAPI) returnToSignIn();
			throw error;
		});
		// Tokens stay in memory. Persisted responses are never reused before this
		// client knows which identity it is serving.
		if (!this.hasCacheIdentity || token !== this.lastToken) {
			this.invalidateCache();
			this.cache.flush();
			this.lastToken = token;
			this.hasCacheIdentity = true;
		}
		return {
			...(token ? { Authorization: `Bearer ${token}` } : {}),
			...(context ? { 'X-Lovat-Team-Context': context } : {}),
			// The rewrite browser preflight permits Authorization and Content-Type.
			// Native requests retain legacy client metadata without a browser preflight.
			...(isTauri
				? {
						'X-Operating-System': operatingSystem(),
						'X-App-Version': appVersion,
						'X-Lovat-Error-Format': 'json-v1',
						'X-Build-Number': buildNumber,
					}
				: {}),
			...(jsonBody ? { 'Content-Type': 'application/json' } : {}),
		};
	}

	async get(path: string, query?: Query): Promise<ApiResponse> {
		const key = this.url(path, query);
		const context = this.teamContext;
		if (this.switchingTeam && path !== '/v1/manager/profile') throw new LovatAPIException('Reloading the active team.');
		const headers = await this.headers(false, context);
		if (context !== this.teamContext && context !== undefined) throw new LovatAPIException('Your active team changed.');
		const generation = this.cacheGeneration;
		const cached = this.cache.get(key);
		if (cached?.etag) headers['If-None-Match'] = cached.etag;

		const fetch = await this.fetcher();
		const response = await this.limitedRead(fetch, key, { headers });
		if (response.status === 401 && this === lovatAPI) returnToSignIn();
		const body = response.status === 304 ? '' : await response.text();
		if (context !== undefined && (context !== this.teamContext || this.switchingTeam) && path !== '/v1/manager/profile')
			throw new LovatAPIException('Your active team changed.');
		// Initial parallel reads can race the profile bootstrap. Only retry reads;
		// a mutation from an old screen must never be replayed under another team.
		if (response.status === 409 && context === undefined && path !== '/v1/manager/profile' && apiErrorFromBody(body).code === 'TEAM_CONTEXT_CHANGED') {
			const profile = await this.get('/v1/manager/profile');
			const next = profile.ok ? profile.json<{ teamContext?: string }>().teamContext : undefined;
			if (typeof next === 'string' && /^\d+:\d+$/.test(next) && !this.switchingTeam) {
				this.setTeamContext(next);
				return this.get(path, query);
			}
		}

		if (response.status === 304 && cached && generation === this.cacheGeneration) {
			return toResponse(200, cached.body, new Headers({ 'content-type': 'application/json' }));
		}
		if (response.status === 200 && generation === this.cacheGeneration) {
			this.cache.put(key, body, response.headers.get('etag'));
		}
		return this.checkTeamResponse(toResponse(response.status, body, response.headers), context);
	}

	private async send(
		method: string,
		path: string,
		body?: unknown,
		query?: Query,
		preconditions: Record<string, string> = {}
	) {
		const context = this.teamContext;
		if (this.switchingTeam) throw new LovatAPIException('Reloading the active team.');
		const fetch = await this.fetcher();
		const requestInit: RequestInit = {
			method,
			headers: {
				...(await this.headers(body !== undefined, context)),
				...preconditions,
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		};
		const response =
			method === 'GET'
				? await this.limitedRead(fetch, this.url(path, query), requestInit)
				: await fetch(this.url(path, query), requestInit);
		if (response.status === 401 && this === lovatAPI) returnToSignIn();
		return this.checkTeamResponse(toResponse(response.status, await response.text(), response.headers), context);
	}

	/** Uncached workspace requests with authenticated conditional writes. */
	resource(method: 'GET' | 'PUT' | 'DELETE', path: string, body?: unknown, preconditions: Record<string, string> = {}) {
		return this.send(method, path, body, undefined, preconditions);
	}

	post(path: string, body?: unknown, query?: Query) {
		return this.send('POST', path, body, query);
	}

	patch(path: string, body?: unknown, query?: Query) {
		return this.send('PATCH', path, body, query);
	}

	put(path: string, body?: unknown, query?: Query) {
		return this.send('PUT', path, body, query);
	}

	delete(path: string, body?: unknown, query?: Query) {
		return this.send('DELETE', path, body, query);
	}

	/** Parse a persisted response for stale-while-revalidate rendering. */
	cachedData<T>(path: string, query: Query | undefined, parse: (json: unknown) => T): T | null {
		if (!this.hasCacheIdentity) return null;
		const entry = this.cache.get(this.url(path, query));
		if (!entry) return null;
		try {
			return parse(JSON.parse(entry.body));
		} catch {
			return null;
		}
	}

	cachedTimestamp(path: string, query?: Query): number | null {
		if (!this.hasCacheIdentity) return null;
		return this.cache.get(this.url(path, query))?.ts ?? null;
	}
}

// Sandbox web builds are pinned to their sandbox API; nothing may override it.
const sandboxOrigin = import.meta.env.LOVAT_AUTH_DASHBOARD === '1' ? defaultApiBase.replace(/\/$/, '') : isTauri ? undefined : webAuth.sandboxApiOrigin;

// `vite dev` only: a fixed token for tool/dev-api.mjs. vite.config.ts defines
// this as an empty string for every build, so no token can ship.
const devToken = __DEV_TOKEN__ || undefined;

export const lovatAPI = new LovatAPI(
	sandboxOrigin ?? defaultApiBase,
	sandboxOrigin !== undefined,
	devToken ? async () => devToken : undefined
);

function returnToSignIn() {
	if (typeof location === 'undefined' || ['/', '/onboarding'].includes(location.pathname))
		return;
	try {
		rememberPitPreview(new URL(location.href), sessionStorage);
	} catch {
		// Sign-in still works if the browser disables storage.
	}
	location.replace('/onboarding');
}

export function initializeApi() {
	lovatAPI.cache.load();
	const stored = prefs.getString('api_base_url');
	if (stored) lovatAPI.baseUrl = stored;
}
