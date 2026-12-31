import { beforeEach, afterEach, vi } from 'vitest';
import { env } from '#lib/server/env.ts';

// Per-worker mutable synthetic configuration; no real deployment secrets are loaded.
vi.mock('#lib/server/env.ts', () => ({ env: {} }));
beforeEach(() => {
	for (const key of Object.keys(env) as (keyof typeof env)[]) delete env[key];
	vi.stubGlobal(
		'fetch',
		vi.fn(() => {
			throw new Error('Unexpected outbound request: install an explicit test stub');
		})
	);
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});
