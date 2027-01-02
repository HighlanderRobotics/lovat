import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { EventSchedule } from '#lib/data/model.ts';
import type { DashboardDataSource } from '#lib/data/source.ts';
import type {
	FormDefinition,
	FormQuestion,
	FormResponse,
} from '#lib/features/forms/domain.ts';
import {
	deriveCustomRatings,
	loadCustomRatings,
} from './custom-form-metrics.ts';

const { resource } = vi.hoisted(() => ({ resource: vi.fn() }));
vi.mock('#lib/api/client.ts', () => ({
	lovatAPI: { resource },
	raise: () => {
		throw new Error('Denied');
	},
}));
const eventId = '2026test';
const q: FormQuestion = {
	id: 'drive',
	title: 'Driving',
	kind: 'Rating',
	hint: '',
	minimum: 0,
	maximum: 10,
	maxPhotos: 1,
	options: [],
	required: false,
};
const response = (
	id: string,
	match: string | null,
	answer: unknown,
	overrides: Partial<FormResponse> = {},
): FormResponse => ({
	id,
	formId: 'form',
	version: 1,
	team: 8033,
	match,
	alliance: null,
	scouter: 'synthetic',
	receivedAt: '2026-01-01T00:00:00Z',
	questions: [q],
	answers: { drive: answer as number },
	...overrides,
});
const form = (
	responses: FormResponse[],
	overrides: Partial<FormDefinition> = {},
): FormDefinition => ({
	id: 'form',
	name: 'Practice',
	target: 'match',
	owner: 'synthetic',
	questions: [q],
	version: 2,
	committed: true,
	acceptResponses: true,
	responses,
	description: '',
	assignments: {},
	shifts: [],
	...overrides,
});
const schedule: EventSchedule = {
	eventId,
	breaks: [],
	matches: [1, 2].map((number) => ({
		key: eventId + '_qm' + number,
		label: 'Q' + number,
		number,
		red: [8033, 114, 1],
		blue: [2, 3, 4],
		redStations: [],
		blueStations: [],
		phase: 'completed',
		level: 'qualification',
		startTime: null,
	})),
};
describe('event-scoped custom ratings', () => {
	test('opt-in samples preserve match-balanced ratings and ignore cross-event responses', () => {
		const [metric] = deriveCustomRatings(
			eventId,
			schedule,
			[
				form([
					response('r1', eventId + '_qm1', 0),
					response('r2', eventId + '_qm1', 4),
					response('r3', eventId + '_qm2', 10),
					response('foreign', '2025test_qm1', 9),
				]),
			],
			[],
			true,
		);
		expect(
			metric.teams
				.get(8033)
				?.samples?.map(({ key, value, observations }) => ({
					key,
					value,
					observations,
				})),
		).toEqual([
			{ key: eventId + '_qm1', value: 2, observations: 2 },
			{ key: eventId + '_qm2', value: 10, observations: 1 },
		]);
	});
	test('balances per-match averages and preserves both observation and match sample sizes', () => {
		const [metric] = deriveCustomRatings(eventId, schedule, [
			form([
				response('r1', eventId + '_qm1', 0),
				response('r2', eventId + '_qm1', 4),
				response('r3', eventId + '_qm2', 10),
			]),
		]);
		expect(metric.teams.get(8033)).toEqual({
			mean: 6,
			observations: 3,
			matches: 2,
		});
		expect(metric.teams.get(114)).toBeUndefined();
	});
	test('does not attribute eventless/team/alliance, unrelated form, mismatched match/robot, void or invalid answers', () => {
		const responses = [
			response('valid', eventId + '_qm1', 0),
			response('valid', eventId + '_qm1', 10),
			response('old', '2025test_qm1', 10),
			response('nearby', '2026testx_qm1', 10),
			response('unknown', eventId + '_qm50', 10),
			response('pit', null, 10),
			response('alliance', eventId + '_qm1', 10, { alliance: 'red' }),
			response('wrongForm', eventId + '_qm1', 10, { formId: 'other' }),
			response('absent', eventId + '_qm1', 10, { team: 9999 }),
			response('void', eventId + '_qm1', 10, { voided: true }),
			response('null', eventId + '_qm1', null),
			response('string', eventId + '_qm1', '9'),
			response('invalid', eventId + '_qm1', 11),
			response('fraction', eventId + '_qm1', 3.5),
			response('nan', eventId + '_qm1', NaN),
			response('badVersion', eventId + '_qm1', 10, { version: 3 }),
		];
		const result = deriveCustomRatings(eventId, schedule, [
			form(responses),
			form(responses, { target: 'team' }),
			form(responses, { target: 'alliance' }),
			form(responses, { local: true }),
		]);
		expect(result).toHaveLength(1);
		expect(result[0].teams.get(8033)).toEqual({
			mean: 0,
			observations: 1,
			matches: 1,
		});
		expect(() =>
			deriveCustomRatings('2025test', schedule, [form(responses)]),
		).toThrow('Schedule event');
	});
	test('keeps form versions and rating scales separate', () => {
		const metrics = deriveCustomRatings(eventId, schedule, [
			form([
				response('r1', eventId + '_qm1', 8),
				response('r2', eventId + '_qm1', 4, {
					version: 2,
					questions: [{ ...q, maximum: 5 }],
				}),
				response('r3', eventId + '_qm2', 9, {
					version: 2,
					questions: [{ ...q, maximum: 10 }],
				}),
			]),
		]);
		expect(metrics).toHaveLength(3);
		expect(metrics.map((item) => item.teams.get(8033)?.mean).sort()).toEqual([
			4, 8, 9,
		]);
	});
});
describe('authorized form loading', () => {
	beforeEach(() => resource.mockReset());
	test('reads only official paginated team workspace and does not publish changes', async () => {
		const connected = {
			kind: 'api',
			listSchedule: vi.fn(async () => schedule),
			listTeams: vi.fn(async () => [{ number: 8033 }]),
		} as unknown as DashboardDataSource;
		resource.mockResolvedValueOnce({
			ok: true,
			json: () => ({
				items: [
					{
						id: 'form',
						deleted: false,
						value: form([response('r1', eventId + '_qm1', 3)]),
					},
				],
				nextSkip: 20,
			}),
		});
		resource.mockResolvedValueOnce({
			ok: true,
			json: () => ({
				items: [
					{ id: 'deleted', deleted: true, value: form([], { id: 'deleted' }) },
				],
				nextSkip: null,
			}),
		});
		const results = await loadCustomRatings(connected, eventId, () => true);
		expect(resource.mock.calls).toEqual([
			['GET', '/v1/manager/workspace/forms?skip=0'],
			['GET', '/v1/manager/workspace/forms?skip=20'],
		]);
		expect(results[0].teams.get(8033)?.mean).toBe(3);
	});
	test('stops between pages if the workspace changed, and never fetches in mock mode', async () => {
		const connected = {
			kind: 'api',
			listSchedule: vi.fn(async () => schedule),
			listTeams: vi.fn(async () => [{ number: 8033 }]),
		} as unknown as DashboardDataSource;
		let active = true;
		resource.mockImplementationOnce(async () => {
			active = false;
			return { ok: true, json: () => ({ items: [], nextSkip: 20 }) };
		});
		await expect(
			loadCustomRatings(connected, eventId, () => active),
		).rejects.toThrow('Workspace changed');
		expect(resource).toHaveBeenCalledTimes(1);
		await expect(
			loadCustomRatings(
				{ kind: 'mock' } as DashboardDataSource,
				eventId,
				() => true,
			),
		).rejects.toThrow('connected workspace');
		expect(resource).toHaveBeenCalledTimes(1);
	});
});

test('only attached pit ratings at this event are used, including roster-only teams', () => {
	const pit = form(
		[
			response('attached', null, 0, { tournamentKey: eventId, team: 9999 }),
			response('other', null, 10, { tournamentKey: '2025test', team: 9999 }),
			response('unknown', null, 10, { team: 9999 }),
			response('conflict', eventId + '_qm1', 10, { tournamentKey: eventId }),
		],
		{ target: 'team' },
	);
	const [metric] = deriveCustomRatings(eventId, schedule, [pit], [9999]);
	expect(metric.target).toBe('team');
	expect(metric.teams.get(9999)).toEqual({
		mean: 0,
		observations: 1,
		matches: 0,
	});
	expect(metric.teams.get(8033)).toBeUndefined();
});
