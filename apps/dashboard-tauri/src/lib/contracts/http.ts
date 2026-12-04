/**
 * `/v2/app` wire envelopes and problem documents.
 *
 * Spec: docs/rewrite/api/conventions.md (JSON and HTTP; problems and status codes).
 */

export interface ResponseMeta {
	schemaVersion: number;
	generatedAt: string;
	dataRevision?: string;
}

export interface Envelope<T> {
	data: T;
	meta: ResponseMeta;
}

export interface Page<T> {
	items: T[];
	nextCursor: string | null;
}

export interface FieldError {
	path: string;
	code: string;
	message: string;
}

/** RFC 9457 problem document. Behavior keys off `code`, never `title`/`detail`. */
export interface Problem {
	type: string;
	title: string;
	status: number;
	code: string;
	detail?: string;
	requestId?: string;
	fieldErrors?: FieldError[];
}

/** Stable problem codes named by the conventions and resource contracts. */
export type ProblemCode =
	| 'invalid_request'
	| 'invalid_cursor'
	| 'invalid_revision'
	| 'invalid_scope'
	| 'permission_denied'
	| 'resource_not_found'
	| 'source_scope_denied'
	| 'session_revoked'
	| 'reauthentication_required'
	| 'idempotency_mismatch'
	| 'operation_in_progress'
	| 'cursor_expired'
	| 'revision_scope_mismatch'
	| 'revision_conflict'
	| 'precondition_required'
	| 'last_admin'
	| 'rate_limited'
	| 'revision_not_available'
	| 'source_preferences_unavailable'
	| 'authorization_state_unavailable'
	| 'projection_too_large'
	| (string & {});

export const SCHEMA_VERSION = 2;

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseEnvelope<T>(value: unknown): Envelope<T> {
	if (!isObject(value) || !('data' in value) || !isObject(value.meta))
		throw new ContractError('Response is not a /v2/app success envelope');
	const meta = value.meta;
	if (
		typeof meta.schemaVersion !== 'number' ||
		typeof meta.generatedAt !== 'string'
	)
		throw new ContractError('Response envelope has invalid meta');
	if (meta.schemaVersion !== SCHEMA_VERSION)
		throw new ContractError(`Unsupported schema version ${meta.schemaVersion}`);
	return value as unknown as Envelope<T>;
}

/** Parse a problem body; fall back to a synthetic problem from the status. */
export function parseProblem(
	status: number,
	body: string | null,
	requestId?: string | null,
): Problem {
	if (body) {
		try {
			const value: unknown = JSON.parse(body);
			if (isObject(value) && typeof value.code === 'string') {
				return {
					type: typeof value.type === 'string' ? value.type : 'about:blank',
					title:
						typeof value.title === 'string' ? value.title : 'Request failed',
					status: typeof value.status === 'number' ? value.status : status,
					code: value.code,
					detail: typeof value.detail === 'string' ? value.detail : undefined,
					requestId:
						typeof value.requestId === 'string'
							? value.requestId
							: (requestId ?? undefined),
					fieldErrors: Array.isArray(value.fieldErrors)
						? (value.fieldErrors as FieldError[])
						: undefined,
				};
			}
		} catch {
			// Fall through to a synthetic problem; never surface raw bodies.
		}
	}
	return {
		type: 'about:blank',
		title: 'Request failed',
		status,
		code: status === 0 ? 'network_error' : `http_${status}`,
		requestId: requestId ?? undefined,
	};
}

export class ContractError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'ContractError';
	}
}

export class ProblemError extends Error {
	constructor(readonly problem: Problem) {
		super(problem.detail ?? problem.title);
		this.name = 'ProblemError';
	}
	get status() {
		return this.problem.status;
	}
	get code(): ProblemCode {
		return this.problem.code;
	}
}

/** Transport failure: the outcome of a mutation is unknown, not failed. */
export class TransportError extends Error {
	constructor(cause: unknown) {
		super(cause instanceof Error ? cause.message : 'Network request failed');
		this.name = 'TransportError';
	}
}

/** Status classes the client may retry automatically (GETs, or keyed mutations). */
export function isRetriableStatus(status: number): boolean {
	return status === 429 || status === 502 || status === 503 || status === 504;
}
