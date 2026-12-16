import { describe, expect, it } from 'vitest';
import { parseEnvelope, parseProblem } from './http.ts';
import {
	MUTATION_ACCESS,
	OPERATIONS,
	QUEUEABLE_OPERATIONS,
	operationPath,
	type OperationId,
} from './operations.ts';
import {
	CAPABILITIES,
	SHARED_WRITE_CAPABILITIES,
	can,
	canOpen,
	legacyRoleFor,
	parseRole,
	resourceAccess,
	roleFromLegacy,
} from './roles.ts';
import {
	defaultSourcePreferences,
	describeRule,
	parseSourcePreferences,
	parseTeamSourceRule,
	parseTournamentSourceRule,
	presetForTeamRule,
	resolveSourceRule,
	sameRule,
	teamRuleFromPreset,
} from './sourceRules.ts';
import {
	viewStateForProblem,
	withRevalidationFailure,
	type ViewState,
} from './viewState.ts';

describe('roles', () => {
	it('maps legacy roles totally and fails closed on unknown values', () => {
		expect(roleFromLegacy('SCOUTING_LEAD')).toBe('admin');
		expect(roleFromLegacy('ANALYST')).toBe('member');
		for (const value of [
			'Scouting Lead',
			'admin',
			'LEAD',
			'',
			null,
			undefined,
			1,
		])
			expect(roleFromLegacy(value)).toBeNull();
		expect(legacyRoleFor('admin')).toBe('SCOUTING_LEAD');
		expect(legacyRoleFor('member')).toBe('ANALYST');
	});

	it('accepts only v2 role values on the v2 boundary', () => {
		expect(parseRole('admin')).toBe('admin');
		expect(parseRole('member')).toBe('member');
		expect(parseRole('SCOUTING_LEAD')).toBeNull();
		expect(parseRole('ANALYST')).toBeNull();
	});

	it('never grants a member a shared write capability', () => {
		for (const capability of SHARED_WRITE_CAPABILITIES)
			expect(can('member', capability)).toBe(false);
		for (const capability of CAPABILITIES)
			expect(can('admin', capability)).toBe(true);
		for (const capability of CAPABILITIES)
			expect(can(null, capability)).toBe(false);
	});

	it('gives members readers for shared features and no administration', () => {
		expect(resourceAccess('member', 'forms')).toBe('read');
		expect(resourceAccess('member', 'picklists')).toBe('read');
		expect(resourceAccess('member', 'strategy')).toBe('read');
		expect(resourceAccess('member', 'picklists', 'private')).toBe('none');
		expect(resourceAccess('member', 'quickBoard')).toBe('none');
		expect(resourceAccess('admin', 'picklists', 'private')).toBe('edit');
		for (const destination of [
			'workspace',
			'members',
			'apiKeys',
			'workspaceExport',
		] as const) {
			expect(canOpen('member', destination)).toBe(false);
			expect(canOpen('admin', destination)).toBe(true);
		}
	});
});

describe('source rules', () => {
	it('defaults new preferences to EXCLUDE [] on both axes', () => {
		expect(defaultSourcePreferences()).toEqual({
			teamSourceRule: { mode: 'EXCLUDE', items: [] },
			tournamentSourceRule: { mode: 'EXCLUDE', items: [] },
		});
	});

	it('canonicalizes by deduplicating and sorting while preserving mode', () => {
		expect(
			parseTeamSourceRule({ mode: 'INCLUDE', items: [8033, 254, 8033] }),
		).toEqual({
			ok: true,
			value: { mode: 'INCLUDE', items: [254, 8033] },
		});
		// Ordinal order, no case folding.
		expect(
			parseTournamentSourceRule({ mode: 'EXCLUDE', items: ['b', 'B', 'a'] }),
		).toEqual({
			ok: true,
			value: { mode: 'EXCLUDE', items: ['B', 'a', 'b'] },
		});
		expect(
			sameRule(
				{ mode: 'INCLUDE', items: [2, 1] },
				{ mode: 'INCLUDE', items: [1, 2, 2] },
			),
		).toBe(true);
		expect(
			sameRule({ mode: 'INCLUDE', items: [] }, { mode: 'EXCLUDE', items: [] }),
		).toBe(false);
	});

	it('rejects malformed rules instead of opening access', () => {
		const bad: unknown[] = [
			null,
			undefined,
			[],
			{ mode: 'ALL', items: [] },
			{ mode: 'INCLUDE' },
			{ mode: 'INCLUDE', items: null },
			{ mode: 'INCLUDE', items: [0] },
			{ mode: 'INCLUDE', items: [1.5] },
			{ mode: 'INCLUDE', items: ['8033'] },
			{ mode: 'INCLUDE', items: [8033, 'x'] },
			{ mode: 'INCLUDE', items: [], extra: true },
			{ mode: 'INCLUDE', items: Array.from({ length: 1001 }, (_, i) => i + 1) },
		];
		for (const value of bad) expect(parseTeamSourceRule(value).ok).toBe(false);
		expect(parseTournamentSourceRule({ mode: 'INCLUDE', items: [''] }).ok).toBe(
			false,
		);
		expect(
			parseTournamentSourceRule({ mode: 'INCLUDE', items: ['x'.repeat(129)] })
				.ok,
		).toBe(false);
		expect(
			parseSourcePreferences({ teamSourceRule: { mode: 'EXCLUDE', items: [] } })
				.ok,
		).toBe(false);
	});

	it('resolves within the authorized catalog only', () => {
		const catalog = [
			{ selector: 254, id: 'ws_254' },
			{ selector: 8033, id: 'ws_8033' },
			{ selector: 1678, id: 'ws_1678' },
		];
		expect(resolveSourceRule({ mode: 'EXCLUDE', items: [] }, catalog)).toEqual([
			'ws_1678',
			'ws_254',
			'ws_8033',
		]);
		expect(resolveSourceRule({ mode: 'INCLUDE', items: [] }, catalog)).toEqual(
			[],
		);
		expect(
			resolveSourceRule({ mode: 'INCLUDE', items: [8033, 9999] }, catalog),
		).toEqual(['ws_8033']);
		expect(
			resolveSourceRule({ mode: 'EXCLUDE', items: [8033] }, catalog),
		).toEqual(['ws_1678', 'ws_254']);
		// A newly authorized source enters an exclusion rule, not an inclusion rule.
		const grown = [...catalog, { selector: 971, id: 'ws_971' }];
		expect(
			resolveSourceRule({ mode: 'EXCLUDE', items: [8033] }, grown),
		).toContain('ws_971');
		expect(
			resolveSourceRule({ mode: 'INCLUDE', items: [8033] }, grown),
		).toEqual(['ws_8033']);
	});

	it('maps the existing dialog presets to legacy rule objects', () => {
		expect(teamRuleFromPreset({ kind: 'ALL_TEAMS' }, 8033)).toEqual({
			mode: 'EXCLUDE',
			items: [],
		});
		expect(teamRuleFromPreset({ kind: 'THIS_TEAM' }, 8033)).toEqual({
			mode: 'INCLUDE',
			items: [8033],
		});
		expect(
			teamRuleFromPreset(
				{ kind: 'SPECIFIC_TEAMS', teams: [3, 1, 2, 4, 5, 6, 7] },
				8033,
			),
		).toEqual({ mode: 'INCLUDE', items: [1, 2, 3, 4, 5, 6, 7] });
		expect(presetForTeamRule({ mode: 'INCLUDE', items: [8033] }, 8033)).toEqual(
			{
				kind: 'THIS_TEAM',
			},
		);
		expect(
			presetForTeamRule({ mode: 'EXCLUDE', items: [254] }, 8033),
		).toBeNull();
		expect(describeRule({ mode: 'INCLUDE', items: [] }, 'team')).toBe(
			'No teams',
		);
		expect(describeRule({ mode: 'EXCLUDE', items: [] }, 'team')).toBe(
			'All teams',
		);
		expect(describeRule({ mode: 'EXCLUDE', items: [1] }, 'team')).toBe(
			'All except 1 team',
		);
	});
});

describe('operations', () => {
	const ids = Object.keys(OPERATIONS) as OperationId[];

	it('matches the 108-operation index with unique method/path pairs', () => {
		expect(ids).toHaveLength(108);
		const pairs = new Set(
			ids.map((id) => `${OPERATIONS[id].method} ${OPERATIONS[id].path}`),
		);
		expect(pairs.size).toBe(108);
	});

	it('classifies every mutation and queues only classified mutations', () => {
		for (const id of ids) {
			if (OPERATIONS[id].method === 'GET')
				expect(MUTATION_ACCESS[id]).toBeUndefined();
			else expect(MUTATION_ACCESS[id], id).toBeDefined();
		}
		for (const id of QUEUEABLE_OPERATIONS)
			expect(OPERATIONS[id].method).not.toBe('GET');
		for (const online of [
			'apiKeys.create',
			'members.promote',
			'members.remove',
			'picklists.share',
			'picklists.delete',
			'contact.create',
			'exports.create',
			'profile.delete',
		] as const)
			expect(QUEUEABLE_OPERATIONS.has(online)).toBe(false);
	});

	it('encodes opaque IDs and rejects invalid ones', () => {
		expect(operationPath('team.overview', { teamId: 'frc/8033' })).toBe(
			'/team/frc%2F8033/overview',
		);
		expect(
			operationPath('strategy.getNote', { planId: 'p1', teamId: 't2' }),
		).toBe('/strategy/plans/p1/notes/t2');
		expect(() => operationPath('team.overview', { teamId: '' })).toThrow(
			RangeError,
		);
		expect(() =>
			operationPath('team.overview', { teamId: 'x'.repeat(129) }),
		).toThrow(RangeError);
	});
});

describe('envelopes and problems', () => {
	it('parses success envelopes and rejects other shapes', () => {
		const value = {
			data: { items: [], nextCursor: null },
			meta: { schemaVersion: 2, generatedAt: 'x' },
		};
		expect(parseEnvelope(value).data).toEqual({ items: [], nextCursor: null });
		expect(() => parseEnvelope({ items: [] })).toThrow();
		expect(() =>
			parseEnvelope({ ...value, meta: { schemaVersion: 1, generatedAt: 'x' } }),
		).toThrow();
	});

	it('parses problem documents and synthesizes one for opaque bodies', () => {
		const body = JSON.stringify({
			type: 'https://api.lovat.app/problems/revision-conflict',
			title: 'This item changed',
			status: 412,
			code: 'revision_conflict',
			fieldErrors: [{ path: '/name', code: 'too_long', message: 'Too long' }],
		});
		expect(parseProblem(412, body, 'req_1')).toMatchObject({
			code: 'revision_conflict',
			requestId: 'req_1',
			fieldErrors: [{ path: '/name' }],
		});
		expect(parseProblem(500, '<html>stack trace</html>')).toMatchObject({
			code: 'http_500',
			title: 'Request failed',
		});
	});
});

describe('view state', () => {
	const problem = (status: number) => parseProblem(status, null);

	it('keeps stale content when revalidation fails', () => {
		const ready: ViewState<number> = {
			status: 'ready',
			data: 1,
			freshness: {
				kind: 'revalidating',
				validatedAt: '2027-01-01T00:00:00.000Z',
			},
		};
		expect(withRevalidationFailure(ready, problem(0))).toEqual({
			status: 'ready',
			data: 1,
			freshness: {
				kind: 'stale',
				validatedAt: '2027-01-01T00:00:00.000Z',
				reason: 'offline',
			},
		});
		// Lost access replaces content rather than keeping it visible.
		expect(withRevalidationFailure(ready, problem(403)).status).toBe('denied');
	});

	it('does not show a cache miss offline as empty', () => {
		expect(viewStateForProblem(problem(0))).toEqual({
			status: 'offline',
			reason: 'cache_miss',
		});
		expect(viewStateForProblem(problem(404)).status).toBe('denied');
		expect(viewStateForProblem(problem(503))).toMatchObject({
			status: 'error',
			retry: true,
		});
	});
});
