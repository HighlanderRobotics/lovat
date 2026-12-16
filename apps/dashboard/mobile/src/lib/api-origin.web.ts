import { browserAuthConfig } from './browser/browser-runtime.web';

// The explicit browser origin gate and the actual API destination use the same normalized config.
export const apiOrigin = browserAuthConfig()?.apiOrigin ?? 'https://unconfigured.invalid';
