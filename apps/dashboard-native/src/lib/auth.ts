import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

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

export async function signIn(signup = false): Promise<string | null> {
  const auth = new AuthSession.AuthRequest({
    clientId, redirectUri, usePKCE: true,
    scopes: ['openid', 'profile', 'email', 'offline_access'],
    extraParams: { audience: 'https://api.lovat.app', ...(signup ? { screen_hint: 'signup' } : {}) },
  });
  const result = await auth.promptAsync(discovery);
  if (result.type === 'error') throw new Error(result.params.error_description ?? 'Sign-in failed.');
  if (result.type !== 'success') return null;
  return save(await AuthSession.exchangeCodeAsync({
    clientId, redirectUri, code: result.params.code,
    extraParams: { code_verifier: auth.codeVerifier! },
  }, discovery));
}

export async function accessToken(): Promise<string | null> {
  const cached = await read();
  if (!cached) return null;
  if (cached.expiresAt > Date.now() / 1000 + 30) return cached.accessToken;
  const refreshToken = cached.refreshToken;
  if (!refreshToken) return null;
  refresh ??= AuthSession.refreshAsync({ clientId, refreshToken }, discovery)
    .then(token => save(token, refreshToken))
    .catch(async (error: unknown) => {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'invalid_grant') {
        await SecureStore.deleteItemAsync(storageKey);
        return null;
      }
      throw error;
    })
    .finally(() => { refresh = undefined; });
  return refresh;
}

export async function signOut() {
  await refresh?.catch(() => null);
  await SecureStore.deleteItemAsync(storageKey);
  await WebBrowser.openBrowserAsync(`${issuer}/v2/logout?client_id=${clientId}`).catch(() => {});
}
