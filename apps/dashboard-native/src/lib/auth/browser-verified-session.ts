import { readAppData } from '../app-api-contract.ts';
import { browserCallback, type BrowserAuthConfig } from './browser-auth-config.ts';

const key = 'lovat.dashboard.browser-verification';
const windowMs = 5 * 60_000;
const failure = 'Sign-in couldn’t be completed. Try signing in again.';
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));

type Transaction = {
  state: string; verifier: string; challengeId: string; installationId: string;
  expires: number; context: string; profileId?: string;
};
type Session = { access: string; binding: string; profileId: string; expires: number };
type Browser = {
  href(): string; navigate(url: string): void; clean(path: string): void;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  fetch: typeof fetch;
};

export class BrowserVerifiedSession {
  private initialized?: Promise<void>;
  private pending?: Promise<void>;
  private generation = 0;
  private session?: Session;
  private readonly issuer: string;
  private readonly context: string;

  private readonly config: BrowserAuthConfig;
  private readonly appVersion: string;
  private readonly browser: Browser;
  private readonly expired: () => void;

  constructor(config: BrowserAuthConfig, appVersion: string, browser: Browser, expired: () => void) {
    this.config = config;
    this.appVersion = appVersion;
    this.browser = browser;
    this.expired = expired;
    this.issuer = 'https://' + config.domain;
    this.context = JSON.stringify([config.origin, config.apiOrigin, config.domain, config.clientId, config.audience]);
  }

  private request(url: string, options: RequestInit = {}) {
    return this.browser.fetch(url, {
      ...options, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15_000),
    });
  }

  private async app<T>(path: string, options: RequestInit = {}) {
    return readAppData<T>(await this.request(this.config.apiOrigin + '/v2/app' + path, options));
  }

  private headers(session: Session) {
    return { Authorization: 'Bearer ' + session.access, 'X-Lovat-Session': session.binding };
  }

  login(signup: boolean, profileId?: string) {
    if (this.pending) return this.pending;
    return this.pending = this.start(signup, profileId).finally(() => { this.pending = undefined; });
  }

  private async start(signup: boolean, profileId?: string) {
    const started = this.generation;
    this.browser.storage.removeItem(key);
    const verifier = random();
    const state = random();
    const installationId = crypto.randomUUID();
    const challenge = await this.app<{ challengeId?: string; nonce?: string }>('/auth/challenges', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: this.config.clientId, installationId }),
    });
    if (typeof challenge?.challengeId !== 'string' || !challenge.challengeId ||
        typeof challenge?.nonce !== 'string' || !challenge.nonce) throw new Error(failure);
    const codeChallenge = encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    if (started !== this.generation) return;
    const retired = profileId !== undefined && this.session?.profileId === profileId ? this.session : undefined;
    if (retired) {
      this.session = undefined;
      await this.revoke(retired).catch(() => {});
    }
    if (started !== this.generation) return;
    this.browser.storage.setItem(key, JSON.stringify({
      state, verifier, challengeId: challenge.challengeId, installationId,
      expires: Date.now() + windowMs, context: this.context, profileId,
    } satisfies Transaction));
    const authorize = new URL(this.issuer + '/authorize');
    authorize.search = new URLSearchParams({
      client_id: this.config.clientId, audience: this.config.audience, redirect_uri: this.config.origin,
      scope: 'openid profile email', response_type: 'code', response_mode: 'query', code_challenge_method: 'S256',
      code_challenge: codeChallenge, state, nonce: challenge.nonce, max_age: '0',
      ...(signup ? { screen_hint: 'signup' } : {}),
    }).toString();
    this.browser.navigate(authorize.href);
  }

  private async finish(started: number) {
    const href = this.browser.href();
    const callback = browserCallback(href, this.config.origin);
    if (!callback) { this.browser.storage.removeItem(key); return; }
    const url = new URL(href);
    const code = url.searchParams.get('code');
    const stored = this.browser.storage.getItem(key);
    this.browser.storage.removeItem(key);
    this.browser.clean(callback.cleanPath);
    if (!callback.valid || !code || !stored) throw new Error(failure);
    const transaction = JSON.parse(stored) as Transaction | null;
    if (!transaction || transaction.context !== this.context ||
      url.searchParams.get('state') !== transaction.state || !Number.isFinite(transaction.expires) ||
      transaction.expires <= Date.now() || !/^[\w-]{43}$/.test(transaction.verifier) ||
      typeof transaction.challengeId !== 'string' || !transaction.challengeId ||
      typeof transaction.installationId !== 'string' || !transaction.installationId ||
      (transaction.profileId !== undefined && typeof transaction.profileId !== 'string')) throw new Error(failure);

    const response = await this.request(this.issuer + '/oauth/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code', client_id: this.config.clientId,
        code_verifier: transaction.verifier, code, redirect_uri: this.config.origin,
      }),
    });
    if (!response.ok || started !== this.generation) throw new Error(failure);
    const result = await response.json();
    if (typeof result?.access_token !== 'string' || !result.access_token ||
      typeof result.id_token !== 'string' || !result.id_token ||
      typeof result.expires_in !== 'number' || !Number.isFinite(result.expires_in) || result.expires_in <= 0) throw new Error(failure);
    const expiry = Date.now() + result.expires_in * 1000;
    const authorization = { Authorization: 'Bearer ' + result.access_token };
    const profile = await this.request(this.config.apiOrigin + '/v1/manager/profile', { headers: authorization });
    const account = profile.ok ? await profile.json() : null;
    if (typeof account?.id !== 'string' || !account.id || started !== this.generation) throw new Error(failure);
    if (transaction.profileId !== undefined && transaction.profileId !== account.id) {
      throw new Error('Sign in with the same Lovat account to continue.');
    }

    // The App API verifies the ID token against the server-issued nonce and the access-token subject.
    // Browser code never trusts claims from an unverified ID token.
    const registered = await this.app<{ sessionToken?: string }>('/auth/sessions', {
      method: 'POST', headers: { ...authorization, 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ challengeId: transaction.challengeId, idToken: result.id_token,
        installation: { id: transaction.installationId, platform: 'web', appVersion: this.appVersion } }),
    });
    if (typeof registered?.sessionToken !== 'string' || !registered.sessionToken) throw new Error(failure);
    const candidate: Session = { access: result.access_token, binding: registered.sessionToken, expires: expiry, profileId: account.id };
    try {
      if (started !== this.generation) throw new Error(failure);
      const bootstrap = await this.app<{ accountState?: string }>('/auth/bootstrap?clientSchemaVersion=2', { headers: this.headers(candidate) });
      if (started !== this.generation || typeof bootstrap?.accountState !== 'string' || !bootstrap.accountState || expiry <= Date.now()) throw new Error(failure);
      this.session = candidate;
    } catch (error) {
      void this.revoke(candidate).catch(() => {});
      throw error;
    }
  }

  async getAccessToken() {
    const started = this.generation;
    try {
      await (this.initialized ??= this.finish(started));
    } catch (error) {
      if (started !== this.generation) return null;
      this.initialized = undefined;
      if (error instanceof Error && error.message === 'Sign in with the same Lovat account to continue.') throw error;
      throw new Error(failure);
    }
    if (this.session && this.session.expires <= Date.now()) await this.reject(this.session.access);
    return this.session?.access ?? null;
  }

  async readBinding(profileId: string) {
    return await this.getAccessToken() && this.session?.profileId === profileId ? this.session.binding : null;
  }

  private clear() {
    this.generation++;
    const session = this.session;
    this.session = undefined;
    this.initialized = Promise.resolve();
    this.browser.storage.removeItem(key);
    return session;
  }

  async reject(token: string | null) {
    if (token !== null && token !== this.session?.access) return;
    this.clear();
    this.expired();
  }

  private revoke(session: Session) {
    return this.app('/auth/logout', { method: 'POST',
      headers: { ...this.headers(session), 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ providerLogout: false }),
    });
  }

  async logout() {
    const session = this.clear();
    if (session) await this.revoke(session).catch(() => {});
    const url = new URL(this.issuer + '/v2/logout');
    url.search = new URLSearchParams({ client_id: this.config.clientId, returnTo: this.config.origin }).toString();
    this.browser.navigate(url.href);
  }
}
