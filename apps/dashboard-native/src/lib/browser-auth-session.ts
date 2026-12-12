import { browserCallback, type BrowserAuthConfig } from './browser-auth-config.ts';

export interface BrowserAuthClient {
  checkSession(): Promise<void>;
  handleRedirectCallback(): Promise<unknown>;
  isAuthenticated(): Promise<boolean>;
  getTokenSilently(): Promise<string>;
  loginWithRedirect(options: { authorizationParams: { screen_hint?: 'signup' } }): Promise<void>;
  logout(options: { openUrl?: false; logoutParams: { returnTo: string } }): Promise<void>;
}

const signInErrors = new Set(['login_required', 'consent_required', 'interaction_required', 'missing_refresh_token', 'invalid_grant']);

export class BrowserAuthSession {
  private readonly config: BrowserAuthConfig;
  private readonly buildClient: () => BrowserAuthClient;
  private readonly address: { href: () => string; clean: (path: string) => void };
  private readonly expired: () => void;
  private client?: BrowserAuthClient;
  private bootstrap?: Promise<void>;
  private generation = 0;
  private lastToken: string | null = null;
  private pendingLogin?: Promise<void>;
  private clearing?: Promise<void>;
  constructor(config: BrowserAuthConfig, buildClient: () => BrowserAuthClient,
    address: { href: () => string; clean: (path: string) => void }, expired: () => void) {
    this.config = config;
    this.buildClient = buildClient;
    this.address = address;
    this.expired = expired;
  }
  private sdk() { return this.client ??= this.buildClient(); }
  private initialize() {
    return this.bootstrap ??= (async () => {
      const callback = browserCallback(this.address.href(), this.config.origin);
      if (callback) {
        try {
          if (!callback.valid) throw new Error('Invalid callback');
          // The SDK validates the original transaction state and exchanges the PKCE code.
          await this.sdk().handleRedirectCallback();
        } catch {
          throw new Error('Sign-in couldn’t be completed. Try signing in again.');
        } finally { this.address.clean(callback.cleanPath); }
      } else {
        await this.sdk().checkSession();
      }
    })();
  }
  async getAccessToken() {
    if (this.clearing) return null;
    const current = this.generation;
    try {
      await this.initialize().catch(error => { if (current === this.generation) this.bootstrap = undefined; throw error; });
      if (current !== this.generation) return null;
      const client = this.sdk();
      if (!await client.isAuthenticated() || current !== this.generation) return null;
      const token = await client.getTokenSilently();
      if (current !== this.generation) return null;
      return this.lastToken = token || null;
    } catch (error) {
      if (current !== this.generation) return null;
      const code = error && typeof error === 'object' && 'error' in error ? error.error : undefined;
      if (typeof code === 'string' && signInErrors.has(code)) {
        if (this.lastToken) await this.reject(this.lastToken);
        return null;
      }
      if (error instanceof Error && error.message === 'Sign-in couldn’t be completed. Try signing in again.') throw error;
      throw new Error('Could not check your browser session. Try again.');
    }
  }
  async login(signup: boolean) {
    if (this.clearing) await this.clearing;
    this.pendingLogin ??= this.sdk().loginWithRedirect({ authorizationParams: signup ? { screen_hint: 'signup' } : {} })
      .finally(() => { this.pendingLogin = undefined; });
    await this.pendingLogin;
  }
  private clear(provider: boolean) {
    this.generation++;
    this.lastToken = null;
    const client = this.sdk();
    this.client = undefined; // Retire this memory cache so a late refresh cannot restore a signed-out session.
    // Do not silently reacquire the provider session after a rejected API token in this tab.
    this.bootstrap = Promise.resolve();
    this.clearing = client.logout({ ...(provider ? {} : { openUrl: false }), logoutParams: { returnTo: this.config.origin } })
      .finally(() => { this.clearing = undefined; });
    return this.clearing;
  }
  async reject(token: string | null) {
    if (token !== null && token !== this.lastToken) return;
    if (!this.clearing) await this.clear(false).catch(() => {});
    this.expired();
  }
  async logout() { await this.clear(true); }
}
