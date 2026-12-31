import * as values from '$app/env/private';

// Runtime reads stay live; tests mock this module with a mutable fixture.
export const env: Record<keyof typeof values, string | undefined> = values;
