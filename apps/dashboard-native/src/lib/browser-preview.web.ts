import type { BrowserMode, BrowserSeed } from './browser-preview';
import { fixtureRequest, previewEvent, previewProfile } from './preview-fixtures';

export const browserMode: BrowserMode = process.env.EXPO_PUBLIC_LOVAT_BROWSER_PREVIEW === '1' ? 'preview' : 'disabled';
export const browserSeed: BrowserSeed | undefined = browserMode === 'preview' ? { profile: previewProfile, event: previewEvent } : undefined;

export function browserRequest(path: string, method: string) {
  if (browserMode !== 'preview') return { status: 503, value: { message: 'Browser sign-in is not available on this branch.' } };
  return fixtureRequest(path, method);
}
