/**
 * `/v2/app` operation registry.
 *
 * Generated from the 108-operation index in docs/rewrite/api/README.md (branch
 * jackshim415/server-dashboard-rewrite-spec). Pages compose these through a
 * feature repository; they never build `/v2/app` URLs ad hoc. Rebuild this list
 * from the index when the contract changes.
 */

import type { Capability } from './roles.ts';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export const OPERATIONS = {
	'auth.createChallenge': { method: 'POST', path: '/auth/challenges' },
	'auth.registerSession': { method: 'POST', path: '/auth/sessions' },
	'auth.getBootstrap': { method: 'GET', path: '/auth/bootstrap' },
	'auth.listSessions': { method: 'GET', path: '/auth/sessions' },
	'auth.revokeSession': {
		method: 'DELETE',
		path: '/auth/sessions/{sessionId}',
	},
	'auth.revokeOtherSessions': {
		method: 'POST',
		path: '/auth/sessions/revoke-others',
	},
	'auth.logout': { method: 'POST', path: '/auth/logout' },
	'events.home': { method: 'GET', path: '/events/{eventId}/home' },
	'events.teams': { method: 'GET', path: '/events/{eventId}/teams' },
	'events.matches': { method: 'GET', path: '/events/{eventId}/matches' },
	'events.rankings': { method: 'GET', path: '/events/{eventId}/rankings' },
	'events.alliances': { method: 'GET', path: '/events/{eventId}/alliances' },
	'team.overview': { method: 'GET', path: '/team/{teamId}/overview' },
	'team.metrics': { method: 'GET', path: '/team/{teamId}/metrics' },
	'team.metric.detail': {
		method: 'GET',
		path: '/team/{teamId}/metrics/{metricId}',
	},
	'team.breakdowns': { method: 'GET', path: '/team/{teamId}/breakdowns' },
	'team.breakdown.detail': {
		method: 'GET',
		path: '/team/{teamId}/breakdowns/{metricId}',
	},
	'team.notes': { method: 'GET', path: '/team/{teamId}/notes' },
	'team.forms': { method: 'GET', path: '/team/{teamId}/forms' },
	'team.matches': { method: 'GET', path: '/team/{teamId}/matches' },
	'team.favorite.get': { method: 'GET', path: '/team/{teamId}/favorite' },
	'team.favorite.set': { method: 'PUT', path: '/team/{teamId}/favorite' },
	'matches.detail': { method: 'GET', path: '/matches/{matchId}' },
	'matches.reports': { method: 'GET', path: '/matches/{matchId}/reports' },
	'reports.detail': { method: 'GET', path: '/reports/{reportId}' },
	'reports.timeline': { method: 'GET', path: '/reports/{reportId}/timeline' },
	'reports.flag.get': { method: 'GET', path: '/reports/{reportId}/flag' },
	'reports.flag.set': { method: 'PUT', path: '/reports/{reportId}/flag' },
	'reports.notes.get': { method: 'GET', path: '/reports/{reportId}/notes' },
	'reports.notes.update': {
		method: 'PATCH',
		path: '/reports/{reportId}/notes',
	},
	'forms.list': { method: 'GET', path: '/forms' },
	'forms.create': { method: 'POST', path: '/forms' },
	'forms.get': { method: 'GET', path: '/forms/{formId}' },
	'forms.update': { method: 'PATCH', path: '/forms/{formId}' },
	'forms.delete': { method: 'DELETE', path: '/forms/{formId}' },
	'forms.duplicate': { method: 'POST', path: '/forms/{formId}/duplicate' },
	'forms.versions.list': { method: 'GET', path: '/forms/{formId}/versions' },
	'forms.versions.get': {
		method: 'GET',
		path: '/forms/{formId}/versions/{versionId}',
	},
	'forms.versions.create': { method: 'POST', path: '/forms/{formId}/versions' },
	'forms.questions.list': { method: 'GET', path: '/forms/{formId}/questions' },
	'forms.templates.list': { method: 'GET', path: '/forms/templates' },
	'forms.templates.get': {
		method: 'GET',
		path: '/forms/templates/{templateId}',
	},
	'forms.templates.publish': {
		method: 'POST',
		path: '/forms/{formId}/template',
	},
	'forms.assignees.list': { method: 'GET', path: '/forms/{formId}/assignees' },
	'forms.coverage.get': { method: 'GET', path: '/forms/{formId}/coverage' },
	'forms.assignments.get': {
		method: 'GET',
		path: '/forms/{formId}/assignments',
	},
	'forms.assignments.replace': {
		method: 'PUT',
		path: '/forms/{formId}/assignments',
	},
	'forms.assignments.preview': {
		method: 'POST',
		path: '/forms/{formId}/assignments/preview',
	},
	'forms.shifts.list': { method: 'GET', path: '/forms/{formId}/shifts' },
	'forms.shifts.replace': { method: 'PUT', path: '/forms/{formId}/shifts' },
	'forms.responses.list': { method: 'GET', path: '/forms/{formId}/responses' },
	'forms.responses.get': {
		method: 'GET',
		path: '/forms/{formId}/responses/{responseId}',
	},
	'forms.responses.correct': {
		method: 'PATCH',
		path: '/forms/{formId}/responses/{responseId}',
	},
	'forms.responses.void': {
		method: 'POST',
		path: '/forms/{formId}/responses/{responseId}/void',
	},
	'forms.responses.history': {
		method: 'GET',
		path: '/forms/{formId}/responses/{responseId}/history',
	},
	'forms.exports.create': { method: 'POST', path: '/forms/{formId}/exports' },
	'preferences.get': { method: 'GET', path: '/preferences' },
	'preferences.options': { method: 'GET', path: '/preferences/options' },
	'preferences.update': { method: 'PATCH', path: '/preferences' },
	'profile.get': { method: 'GET', path: '/me' },
	'profile.update': { method: 'PATCH', path: '/me' },
	'profile.delete': { method: 'DELETE', path: '/me' },
	'workspace.get': { method: 'GET', path: '/workspace' },
	'workspace.requestEmailChange': {
		method: 'POST',
		path: '/workspace/email-changes',
	},
	'workspace.emailChangeStatus': {
		method: 'GET',
		path: '/workspace/email-changes/{changeId}',
	},
	'workspace.resendEmailChange': {
		method: 'POST',
		path: '/workspace/email-changes/{changeId}/resend',
	},
	'workspace.cancelEmailChange': {
		method: 'DELETE',
		path: '/workspace/email-changes/{changeId}',
	},
	'workspace.verifyEmailChange': {
		method: 'POST',
		path: '/workspace/email-changes/{changeId}/verify',
	},
	'members.list': { method: 'GET', path: '/members' },
	'members.get': { method: 'GET', path: '/members/{membershipId}' },
	'members.update': { method: 'PATCH', path: '/members/{membershipId}' },
	'members.promote': { method: 'POST', path: '/members/promotions' },
	'members.remove': { method: 'DELETE', path: '/members/{membershipId}' },
	'apiKeys.list': { method: 'GET', path: '/api-keys' },
	'apiKeys.get': { method: 'GET', path: '/api-keys/{keyId}' },
	'apiKeys.create': { method: 'POST', path: '/api-keys' },
	'apiKeys.rename': { method: 'PATCH', path: '/api-keys/{keyId}' },
	'apiKeys.revokeMany': { method: 'POST', path: '/api-keys/revocations' },
	'contact.create': { method: 'POST', path: '/contact' },
	'media.get': { method: 'GET', path: '/media/{mediaId}' },
	'exports.create': { method: 'POST', path: '/exports' },
	'exports.get': { method: 'GET', path: '/exports/{exportId}' },
	'exports.download': { method: 'GET', path: '/exports/{exportId}/download' },
	'picklists.catalog': { method: 'GET', path: '/picklists/catalog' },
	'picklists.list': { method: 'GET', path: '/picklists' },
	'picklists.create': { method: 'POST', path: '/picklists' },
	'picklists.get': { method: 'GET', path: '/picklists/{picklistId}' },
	'picklists.ranking': {
		method: 'GET',
		path: '/picklists/{picklistId}/ranking',
	},
	'picklists.team': {
		method: 'GET',
		path: '/picklists/{picklistId}/team/{teamId}',
	},
	'picklists.preview': { method: 'POST', path: '/picklists/preview' },
	'picklists.update': { method: 'PATCH', path: '/picklists/{picklistId}' },
	'picklists.setMode': { method: 'PUT', path: '/picklists/{picklistId}/mode' },
	'picklists.reorder': { method: 'PUT', path: '/picklists/{picklistId}/order' },
	'picklists.share': { method: 'PUT', path: '/picklists/{picklistId}/sharing' },
	'picklists.duplicate': {
		method: 'POST',
		path: '/picklists/{picklistId}/duplicates',
	},
	'picklists.export': {
		method: 'POST',
		path: '/picklists/{picklistId}/exports',
	},
	'picklists.delete': { method: 'DELETE', path: '/picklists/{picklistId}' },
	'strategy.home': { method: 'GET', path: '/strategy/home' },
	'strategy.createPlan': { method: 'POST', path: '/strategy/plans' },
	'strategy.getPlan': { method: 'GET', path: '/strategy/plans/{planId}' },
	'strategy.boards': { method: 'GET', path: '/strategy/plans/{planId}/boards' },
	'strategy.getBoard': { method: 'GET', path: '/strategy/boards/{boardId}' },
	'strategy.saveBoard': { method: 'PUT', path: '/strategy/boards/{boardId}' },
	'strategy.createQuickBoard': {
		method: 'POST',
		path: '/strategy/quick-boards',
	},
	'strategy.notes': { method: 'GET', path: '/strategy/plans/{planId}/notes' },
	'strategy.getNote': {
		method: 'GET',
		path: '/strategy/plans/{planId}/notes/{teamId}',
	},
	'strategy.saveNote': {
		method: 'PUT',
		path: '/strategy/plans/{planId}/notes/{teamId}',
	},
	'strategy.acknowledgeSchedule': {
		method: 'POST',
		path: '/strategy/plans/{planId}/schedule-acknowledgements',
	},
} as const satisfies Record<string, { method: HttpMethod; path: string }>;

export type OperationId = keyof typeof OPERATIONS;

type PathParams<P extends string> =
	P extends `${string}{${infer K}}${infer Rest}`
		? { [key in K]: string } & PathParams<Rest>
		: unknown;

export type OperationParams<Op extends OperationId> = PathParams<
	(typeof OPERATIONS)[Op]['path']
>;

/** Fill `{param}` segments with URL-encoded opaque IDs (1–128 characters). */
export function operationPath<Op extends OperationId>(
	op: Op,
	params: OperationParams<Op>,
): string {
	const values = params as Record<string, string>;
	return OPERATIONS[op].path.replace(/\{(\w+)\}/g, (_, key: string) => {
		const value = values[key];
		if (typeof value !== 'string' || value.length < 1 || value.length > 128)
			throw new RangeError(`Invalid ${key} for ${op}`);
		return encodeURIComponent(value);
	});
}

export function isReadOperation(op: OperationId): boolean {
	return OPERATIONS[op].method === 'GET';
}

/**
 * Authorization class of a mutating operation, from the permission matrix:
 * - `admin`: shared-resource write; current admin role plus the capability.
 * - `personal`: own preferences/profile/favorites/flags/sessions/contact.
 * - `readDerived`: an export of data the caller can already read.
 * - `session`: authentication flow.
 */
export type MutationAccess =
	| { kind: 'admin'; capability: Capability }
	| { kind: 'personal' }
	| { kind: 'readDerived' }
	| { kind: 'session' };

const admin = (capability: Capability): MutationAccess => ({
	kind: 'admin',
	capability,
});
const personal: MutationAccess = { kind: 'personal' };
const session: MutationAccess = { kind: 'session' };

export const MUTATION_ACCESS: Partial<Record<OperationId, MutationAccess>> = {
	'auth.createChallenge': session,
	'auth.registerSession': session,
	'auth.revokeSession': session,
	'auth.revokeOtherSessions': session,
	'auth.logout': session,
	'team.favorite.set': personal,
	'reports.flag.set': personal,
	'reports.notes.update': admin('reports:manage'),
	'forms.create': admin('forms:manage'),
	'forms.update': admin('forms:manage'),
	'forms.delete': admin('forms:manage'),
	'forms.duplicate': admin('forms:manage'),
	'forms.versions.create': admin('forms:manage'),
	'forms.templates.publish': admin('forms:manage'),
	'forms.assignments.replace': admin('forms:manage'),
	'forms.assignments.preview': admin('forms:manage'),
	'forms.shifts.replace': admin('forms:manage'),
	'forms.responses.correct': admin('responses:manage'),
	'forms.responses.void': admin('responses:manage'),
	'forms.exports.create': { kind: 'readDerived' },
	'preferences.update': personal,
	'profile.update': personal,
	'profile.delete': personal,
	'workspace.requestEmailChange': admin('workspace:manage'),
	'workspace.resendEmailChange': admin('workspace:manage'),
	'workspace.cancelEmailChange': admin('workspace:manage'),
	'workspace.verifyEmailChange': admin('workspace:manage'),
	'members.update': admin('members:manage'),
	'members.promote': admin('members:manage'),
	'members.remove': admin('members:manage'),
	'apiKeys.create': admin('api_keys:manage'),
	'apiKeys.rename': admin('api_keys:manage'),
	'apiKeys.revokeMany': admin('api_keys:manage'),
	'contact.create': personal,
	// General workspace export is admin-only; resource exports are read-derived.
	'exports.create': admin('workspace:manage'),
	'picklists.create': admin('picklists:create'),
	'picklists.preview': admin('picklists:manage'),
	'picklists.update': admin('picklists:manage'),
	'picklists.setMode': admin('picklists:manage'),
	'picklists.reorder': admin('picklists:manage'),
	'picklists.share': admin('picklists:share'),
	'picklists.duplicate': admin('picklists:create'),
	'picklists.export': { kind: 'readDerived' },
	'picklists.delete': admin('picklists:manage'),
	'strategy.createPlan': admin('strategy:write'),
	'strategy.saveBoard': admin('strategy:write'),
	'strategy.createQuickBoard': admin('strategy:write'),
	'strategy.saveNote': admin('strategy:write'),
	'strategy.acknowledgeSchedule': admin('strategy:write'),
};

/**
 * Operations allowed into the offline outbox (offline-and-sync.md operation
 * matrix). Everything else is online-only and requires a fresh user action:
 * keys, membership, email, deletion, sharing, exports and contact.
 */
export const QUEUEABLE_OPERATIONS: ReadonlySet<OperationId> =
	new Set<OperationId>([
		'team.favorite.set',
		'reports.flag.set',
		'preferences.update',
		'forms.create',
		'forms.update',
		'forms.versions.create',
		'forms.assignments.replace',
		'forms.shifts.replace',
		'picklists.create',
		'picklists.update',
		'picklists.setMode',
		'picklists.reorder',
		'strategy.saveBoard',
		'strategy.saveNote',
	]);
