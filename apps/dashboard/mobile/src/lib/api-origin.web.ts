import { stagingLoginOrigin } from '@lovat/dashboard-core';
import { browserAuthConfig, pilot, pilotReady } from './browser/browser-runtime.web';

// The explicit browser origin gate and the actual API destination use the same normalized config.
export const apiOrigin = (pilot ? (pilotReady ? stagingLoginOrigin : undefined) : browserAuthConfig()?.apiOrigin) ?? 'https://unconfigured.invalid';
