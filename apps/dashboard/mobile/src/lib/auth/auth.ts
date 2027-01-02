import type { DashboardLogin } from '@lovat/dashboard-core';
import { dashboardLogin, nativeLoginReturn } from '@lovat/dashboard-core';
import { digestStringAsync, CryptoDigestAlgorithm } from 'expo-crypto';
import * as AuthSession from 'expo-auth-session';
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { apiOrigin } from '../api-origin';
import { readAppData } from '../app-api-contract';
import { expo } from '../../../app.json';

export const loginPilot = process.env.EXPO_PUBLIC_LOVAT_AUTH_DASHBOARD === '1';
const pilot = dashboardLogin({
  api: apiOrigin, platform: Platform.OS,
  random: () => (randomUUID() + randomUUID()).replace(/-/g, ''),
  hash: value => digestStringAsync(CryptoDigestAlgorithm.SHA256, value),
  open: async url => {
    const result = await WebBrowser.openAuthSessionAsync(url, nativeLoginReturn);
    if (result.type !== 'success') throw new Error('Sign-in cancelled.');
    return new URL(result.url);
  },
});
const issuer = 'https://lovat.us.auth0.com';
const clientId = 'PaUUK4Sjmcdy5oueW7geI2rgMfuWd1G4';
const scheme = 'com.frc8033.lovatdashboard';
const redirectUri = `${scheme}://lovat.us.auth0.com/${Platform.OS === 'android' ? 'android' : 'ios'}/${scheme}/callback`;
const discovery = {
  authorizationEndpoint: issuer + '/authorize',
  tokenEndpoint: issuer + '/oauth/token',
  endSessionEndpoint: issuer + '/v2/logout',
};
const storageKey = 'lovat.dashboard.auth';
const installationKey = 'lovat.dashboard.installation';
const bindingKey = 'lovat.dashboard.auth.v2';
type Binding = { profileId: string; origin: string; token: string };
let verifyingAppSession: Promise<boolean> | undefined;
let generation = 0;
let sessionExpired: (() => void) | undefined;

export function observeSessionExpiry(callback: () => void) {
  sessionExpired = callback;
  return () => { if (sessionExpired === callback) sessionExpired = undefined; };
}
type Credentials = { accessToken: string; refreshToken?: string; expiresAt: number };
let refresh: Promise<string | null> | undefined;

async function read(): Promise<Credentials | null> {
  const value = await SecureStore.getItemAsync(storageKey);
  return value ? (JSON.parse(value) as Credentials) : null;
}

async function save(token: AuthSession.TokenResponse, fallback?: string) {
  const value = {
    accessToken: token.accessToken,
    refreshToken: token.refreshToken ?? fallback,
    expiresAt: token.issuedAt + (token.expiresIn ?? 3600),
  };
  await SecureStore.setItemAsync(storageKey, JSON.stringify(value));
  return value.accessToken;
}

async function authenticate(signup = false, nonce?: string) {
  const auth = new AuthSession.AuthRequest({
    clientId, redirectUri, usePKCE: true,
    scopes: nonce ? ['openid', 'profile', 'email'] : ['openid', 'profile', 'email', 'offline_access'],
    extraParams: {
      audience: 'https://api.lovat.app',
      ...(signup ? { screen_hint: 'signup' } : {}),
      ...(nonce ? { nonce, max_age: '0' } : {}),
    },
  });
  const result = await auth.promptAsync(discovery);
  if (result.type === 'error') throw new Error(result.params.error_description ?? 'Sign-in failed.');
  if (result.type !== 'success') return null;
  if (!auth.codeVerifier) throw new Error('The sign-in request expired. Try again.');
  return AuthSession.exchangeCodeAsync({
    clientId, redirectUri, code: result.params.code,
    extraParams: { code_verifier: auth.codeVerifier },
  }, discovery);
}

export async function signIn(signup: boolean | DashboardLogin = false): Promise<string | null> {
  if (typeof signup !== 'boolean') {
    if (!loginPilot) throw new Error('Login unavailable.');
    return (await pilot.login(signup))?.accessToken ?? null;
  }
  const token = await authenticate(signup);
  return token ? save(token) : null;
}

async function getBinding(): Promise<Binding | null> {
  const value = await SecureStore.getItemAsync(bindingKey);
  if (!value) return null;
  const stored = JSON.parse(value) as Binding;
  return stored.origin === apiOrigin ? stored : null;
}

export async function readAppSession(profileId: string): Promise<string | null> {
  if (loginPilot) {
    const current = await pilot.session();
    return current?.profileId === profileId ? current.accessToken : null;
  }
  const value = await getBinding();
  return value?.profileId === profileId ? value.token : null;
}

async function postApp<T>(path: string, body: object, headers: Record<string, string> = {}, signal?: AbortSignal) {
  return readAppData<T>(await fetch(apiOrigin + '/v2/app' + path, {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  }));
}

async function establishAppSession(profileId: string): Promise<boolean> {
  const started = generation;
  let installationId = await SecureStore.getItemAsync(installationKey);
  if (!installationId) {
    installationId = randomUUID();
    await SecureStore.setItemAsync(installationKey, installationId);
  }
  const challenge = await postApp<{ challengeId: string; nonce: string }>('/auth/challenges', { clientId, installationId });
  if (!challenge?.nonce || !challenge.challengeId) throw new Error('Lovat could not start account verification.');
  if (started !== generation) return false;
  const token = await authenticate(false, challenge.nonce);
  if (!token || started !== generation) return false;
  if (!token.idToken) throw new Error('Lovat could not verify the sign-in.');

  const response = await fetch(apiOrigin + '/v1/manager/profile', {
    headers: { Authorization: 'Bearer ' + token.accessToken },
  });
  const confirmed: { id?: string } | null = response.ok ? await response.json() : null;
  if (confirmed?.id !== profileId) throw new Error('Sign in with the same Lovat account to continue.');
  if (started !== generation) return false;

  const binding = await postApp<{ sessionToken: string | null }>('/auth/sessions', {
    challengeId: challenge.challengeId,
    idToken: token.idToken,
    installation: { id: installationId, platform: Platform.OS, appVersion: expo.version },
  }, { Authorization: 'Bearer ' + token.accessToken, 'Idempotency-Key': randomUUID() });
  if (!binding?.sessionToken) throw new Error('Lovat could not establish a verified session.');
  if (started !== generation) return false;
  await SecureStore.setItemAsync(bindingKey, JSON.stringify({
    profileId, origin: apiOrigin, token: binding.sessionToken,
  } satisfies Binding));
  return started === generation;
}

export function verifyAppSession(profileId: string) {
  if (loginPilot) return readAppSession(profileId).then(Boolean);
  verifyingAppSession ??= establishAppSession(profileId).finally(() => { verifyingAppSession = undefined; });
  return verifyingAppSession;
}

export async function accessToken(): Promise<string | null> {
  if (loginPilot) return (await pilot.session())?.accessToken ?? null;
  const cached = await read();
  if (!cached) return null;
  if (cached.expiresAt > Date.now() / 1000 + 30) return cached.accessToken;
  const refreshToken = cached.refreshToken;
  if (!refreshToken) return null;
  const started = generation;
  refresh ??= AuthSession.refreshAsync({ clientId, refreshToken }, discovery)
    .then(token => started === generation ? save(token, refreshToken) : null)
    .catch(async (error: unknown) => {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'invalid_grant') {
        if (started === generation) await SecureStore.deleteItemAsync(storageKey);
        return null;
      }
      throw error;
    })
    .finally(() => { refresh = undefined; });
  return refresh;
}

export async function expireRejectedToken(rejected: string | null) {
  if (loginPilot) {
    if (!rejected || rejected === await accessToken()) { pilot.clear(); sessionExpired?.(); }
    return;
  }
  if (!sessionExpired) return;
  const started = generation;
  await refresh?.catch(() => null);
  const credentials = await read();
  if (started !== generation) return;
  if (rejected !== null && credentials?.accessToken !== rejected) return;
  if (rejected === null && credentials && credentials.expiresAt > Date.now() / 1000) return;
  generation++;
  await Promise.all([SecureStore.deleteItemAsync(storageKey), SecureStore.deleteItemAsync(bindingKey)]);
  sessionExpired?.();
}

export async function signOut() {
  if (loginPilot) return pilot.clear();
  generation++;
  await refresh?.catch(() => null);
  const [credentials, binding] = await Promise.all([read(), getBinding()]);
  await Promise.all([SecureStore.deleteItemAsync(storageKey), SecureStore.deleteItemAsync(bindingKey)]);
  if (credentials && binding && credentials.expiresAt > Date.now() / 1000) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    void postApp('/auth/logout', { providerLogout: false }, {
      Authorization: 'Bearer ' + credentials.accessToken,
      'X-Lovat-Session': binding.token,
      'Idempotency-Key': randomUUID(),
    }, controller.signal).catch(() => {}).finally(() => clearTimeout(timeout));
  }
  await WebBrowser.openBrowserAsync(`${issuer}/v2/logout?client_id=${clientId}`).catch(() => {});
}
