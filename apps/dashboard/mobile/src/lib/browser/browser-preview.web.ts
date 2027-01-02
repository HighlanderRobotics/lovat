import type { BrowserMode, BrowserSeed } from './browser-preview';
import { browserAuthConfig, isPreviewBuild, pilot, pilotReady } from './browser-runtime.web';
import { fixtureRequest, previewEvent, previewProfile } from './preview-fixtures';

export const browserMode: BrowserMode = isPreviewBuild ? 'preview'
  : (pilot ? pilotReady : browserAuthConfig()) ? 'authenticated' : 'disabled';
export const browserSeed: BrowserSeed | undefined = browserMode === 'preview' ? { profile: previewProfile, event: previewEvent } : undefined;

export function browserRequest(path: string, method: string) {
  if (browserMode !== 'preview') return { status: 503, value: { message: 'Browser sign-in is not available on this branch.' } };
  return fixtureRequest(path, method);
}
