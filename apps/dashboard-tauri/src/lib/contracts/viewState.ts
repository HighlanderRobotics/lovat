/**
 * Discriminated page state with independent freshness and save state.
 *
 * Spec: docs/rewrite/architecture/dashboard.md (state ownership) and
 * requirements CORE-002/CORE-004. `ready + stale + offline` is valid; emptiness
 * is never inferred from an absent body, and a cache miss offline is not empty.
 */

import type { Problem } from './http.ts';

export type Freshness =
	| { kind: 'fresh'; validatedAt: string }
	| { kind: 'revalidating'; validatedAt: string | null }
	| {
			kind: 'stale';
			validatedAt: string;
			reason: 'offline' | 'error' | 'expired';
	  };

export type SaveState =
	| { kind: 'idle' }
	| { kind: 'savedLocally'; localRevision: number }
	| { kind: 'pending'; operationId: string }
	| { kind: 'synced'; revision: string }
	| { kind: 'conflict'; operationId: string }
	| { kind: 'blocked'; reason: 'permission' | 'offline_only' | 'expired' }
	| { kind: 'failed'; problem: Problem };

export type ViewState<T> =
	| { status: 'loading' }
	| { status: 'ready'; data: T; freshness: Freshness }
	| { status: 'empty'; freshness: Freshness }
	| { status: 'partial'; data: T; missing: string[]; freshness: Freshness }
	| { status: 'error'; problem: Problem; retry: boolean }
	| { status: 'denied'; problem: Problem }
	| { status: 'offline'; reason: 'cache_miss' | 'lease_expired' };

/** Map a failed read with no usable snapshot to its view state. */
export function viewStateForProblem<T>(problem: Problem): ViewState<T> {
	if (problem.status === 403 || problem.status === 404)
		return { status: 'denied', problem };
	if (problem.status === 0) return { status: 'offline', reason: 'cache_miss' };
	return {
		status: 'error',
		problem,
		retry: problem.status >= 500 || problem.status === 429,
	};
}

/**
 * Keep usable content while a revalidation fails: a stale snapshot stays
 * `ready`/`partial` with stale freshness instead of being replaced by an error.
 */
export function withRevalidationFailure<T>(
	current: ViewState<T>,
	problem: Problem,
): ViewState<T> {
	if (
		current.status === 'ready' ||
		current.status === 'partial' ||
		current.status === 'empty'
	) {
		const validatedAt = current.freshness.validatedAt;
		if (problem.status === 403 || problem.status === 404)
			return viewStateForProblem(problem);
		if (validatedAt == null) return viewStateForProblem(problem);
		return {
			...current,
			freshness: {
				kind: 'stale',
				validatedAt,
				reason: problem.status === 0 ? 'offline' : 'error',
			},
		};
	}
	return viewStateForProblem(problem);
}

export function hasContent<T>(
	state: ViewState<T>,
): state is Extract<ViewState<T>, { status: 'ready' | 'partial' }> {
	return state.status === 'ready' || state.status === 'partial';
}
