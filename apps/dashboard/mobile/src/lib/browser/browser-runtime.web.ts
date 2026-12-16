import { isVerifiedBrowserSandbox, resolveBrowserAuth } from '../auth/browser-auth-config';

export const isPreviewBuild = process.env.EXPO_PUBLIC_LOVAT_BROWSER_PREVIEW === '1';

export const usesVerifiedBrowserSession = process.env.EXPO_PUBLIC_LOVAT_BROWSER_APP_V2 === '1';

export function browserAuthConfig() {
  if (isPreviewBuild || typeof window === 'undefined' || !window.isSecureContext) return;
  const config = resolveBrowserAuth({
    origin: process.env.EXPO_PUBLIC_LOVAT_BROWSER_AUTH_ORIGIN,
    apiOrigin: process.env.EXPO_PUBLIC_LOVAT_API_BASE,
    domain: process.env.EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_DOMAIN,
    clientId: process.env.EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_CLIENT_ID,
    audience: process.env.EXPO_PUBLIC_LOVAT_BROWSER_AUTH0_AUDIENCE,
  }, window.location.origin);
  return config && (!usesVerifiedBrowserSession || isVerifiedBrowserSandbox(config)) ? config : undefined;
}
