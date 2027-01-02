import { stagingLoginOrigin } from '@lovat/dashboard-core';
import type { BrowserMode, BrowserSeed } from './browser-preview';
import { browserAuthConfig, isPreviewBuild } from './browser-runtime.web';
import { fixtureRequest, previewEvent, previewProfile } from './preview-fixtures';

const pilot = process.env.EXPO_PUBLIC_LOVAT_AUTH_DASHBOARD === '1';
const pilotReady = typeof window !== 'undefined' && window.isSecureContext
  && process.env.EXPO_PUBLIC_LOVAT_BROWSER_AUTH_ORIGIN === window.location.origin
  && process.env.EXPO_PUBLIC_LOVAT_API_BASE === stagingLoginOrigin;

export const browserMode: BrowserMode = isPreviewBuild ? 'preview'
  : (pilot ? pilotReady : browserAuthConfig()) ? 'authenticated' : 'disabled';
export const browserSeed: BrowserSeed | undefined = browserMode === 'preview' ? { profile: previewProfile, event: previewEvent } : undefined;

export function browserRequest(path: string, method: string) {
  if (browserMode !== 'preview') return { status: 503, value: { message: 'Browser sign-in is not available on this branch.' } };
  return fixtureRequest(path, method);
}
