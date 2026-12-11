import { describe, expect, it, vi } from 'vitest';
import { DashboardSession } from '#lib/app/session.svelte.ts';
import { createMockDataSource } from '#lib/data/mock/source.ts';
import type { DashboardDataSource } from '#lib/data/source.ts';
import type {
	EventSchedule,
	EventSummary,
	TeamStanding,
	TournamentSummary,
} from '#lib/data/model.ts';
function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: Error) => void;
	const promise = new Promise<T>((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, resolve, reject };
}
const event = (id: string): EventSummary => ({ id, name: id, team: 1 });
const tournament = (key: string): TournamentSummary => ({
	key,
	name: key,
	location: null,
	startDate: null,
	participant: false,
});
const row = (eventId: string): TeamStanding => ({
	eventId,
	team: { number: 1, name: eventId, branding: {} },
	rank: 1,
	record: null,
	played: null,
	rankingPoints: null,
	averageScore: null,
});
function source(
	overrides: Partial<DashboardDataSource> = {},
): DashboardDataSource {
	return {
		...createMockDataSource(),
		currentEvent: async () => event('a'),
		listStandings: async (id) => [row(id)],
		listTeams: async (id) => [{ number: 1, name: id, branding: {} }],
		matchStatus: async (eventId) => ({
			eventId,
			team: 1,
			now: null,
			next: null,
		}),
		...overrides,
	};
}
describe('shared event context', () => {
	it('coalesces bootstrap and keeps a complete roster when rankings are unpublished', async () => {
		const data = createMockDataSource({ scenario: 'unranked' });
		const current = vi.spyOn(data, 'currentEvent');
		const session = new DashboardSession(data);
		await Promise.all([session.ensureLoaded(), session.ensureLoaded()]);
		expect(current).toHaveBeenCalledTimes(1);
		expect(session.standings).toEqual([]);
		expect(session.roster?.length).toBe(38);
	});
	it('coalesces pending schedules and discards results after a tournament switch', async () => {
		const old = deferred<EventSchedule>();
		const next = deferred<EventSchedule>();
		let selected = 'a';
		const listSchedule = vi.fn((id: string) =>
			id === 'a' ? old.promise : next.promise,
		);
		const data = source({
			currentEvent: async () => event(selected),
			selectTournament: async (choice) => {
				selected = choice!.key;
			},
			listSchedule,
		});
		const session = new DashboardSession(data);
		await session.ensureLoaded();
		const first = session.loadSchedule();
		const duplicate = session.loadSchedule();
		await vi.waitFor(() => expect(listSchedule).toHaveBeenCalledTimes(1));
		await session.selectTournament(tournament('b'));
		const latest = session.loadSchedule();
		const schedule = (id: string): EventSchedule => ({
			eventId: id,
			matches: [],
			breaks: [],
		});
		next.resolve(schedule('b'));
		await latest;
		old.resolve(schedule('a'));
		await Promise.all([first, duplicate]);
		expect(listSchedule.mock.calls).toEqual([['a'], ['b']]);
		expect(session.schedule?.eventId).toBe('b');
	});
	it('ignores an older bootstrap that finishes after a tournament selection', async () => {
		const old = deferred<TeamStanding[]>();
		let selected = 'a';
		let oldReadStarted = false;
		const data = source({
			currentEvent: async () => event(selected),
			selectTournament: async (t) => {
				selected = t!.key;
			},
			listStandings: (id) =>
				id === 'a'
					? ((oldReadStarted = true), old.promise)
					: Promise.resolve([row(id)]),
		});
		const session = new DashboardSession(data);
		const loading = session.ensureLoaded();
		await vi.waitFor(() => expect(oldReadStarted).toBe(true));
		await session.selectTournament(tournament('b'));
		old.resolve([row('a')]);
		await loading;
		expect(session.event?.id).toBe('b');
		expect(session.standings[0].eventId).toBe('b');
		expect(session.roster?.[0].name).toBe('b');
	});
	it('retains the entire successful snapshot if a refresh fails', async () => {
		let failed = false;
		const session = new DashboardSession(
			source({
				listStandings: async (id) => {
					if (failed) throw new Error('offline');
					return [row(id)];
				},
			}),
		);
		await session.ensureLoaded();
		failed = true;
		await expect(session.refreshEvent()).rejects.toThrow('offline');
		expect(session.event?.id).toBe('a');
		expect(session.standings[0].eventId).toBe('a');
		expect(session.roster?.[0].name).toBe('a');
	});
	it('marks unavailable directories separately from an empty directory', async () => {
		const session = new DashboardSession(
			source({
				listTeams: async () => {
					throw new Error('offline');
				},
			}),
		);
		await session.ensureLoaded();
		expect(session.rosterFailed).toBe(true);
		expect(session.roster).toBeUndefined();
		expect(session.standings).toHaveLength(1);
	});
	it('allows no tournament and no team without substituting a demo team', async () => {
		const noEvent = new DashboardSession(
			createMockDataSource({ scenario: 'no-event' }),
		);
		await noEvent.ensureLoaded();
		expect(noEvent.event).toBeUndefined();
		expect(noEvent.user).toBeDefined();
		const noTeam = new DashboardSession(
			createMockDataSource({ scenario: 'no-team' }),
		);
		await noTeam.ensureLoaded();
		expect(noTeam.event?.team).toBeNull();
		expect(noTeam.matchStatus?.next).toBeNull();
	});
	it('discards old-event status and schedule responses', async () => {
		const status =
			deferred<Awaited<ReturnType<DashboardDataSource['matchStatus']>>>();
		const schedule =
			deferred<Awaited<ReturnType<DashboardDataSource['listSchedule']>>>();
		let selected = 'a',
			slow = false;
		let scheduleStarted = false;
		const session = new DashboardSession(
			source({
				currentEvent: async () => event(selected),
				selectTournament: async (t) => {
					selected = t!.key;
				},
				matchStatus: async (eventId) =>
					slow && eventId === 'a'
						? status.promise
						: { eventId, team: 1, now: null, next: null },
				listSchedule: async () => {
					scheduleStarted = true;
					return schedule.promise;
				},
			}),
		);
		await session.ensureLoaded();
		slow = true;
		const refresh = session.refreshMatchStatus();
		const loading = session.loadSchedule();
		await vi.waitFor(() => expect(scheduleStarted).toBe(true));
		await session.selectTournament(tournament('b'));
		status.resolve({ eventId: 'a', team: 1, now: null, next: null });
		schedule.resolve({ eventId: 'a', matches: [], breaks: [] });
		await Promise.all([refresh, loading]);
		expect(session.matchStatus?.eventId).toBe('b');
		expect(session.schedule).toBeUndefined();
	});
});

it('retains a complete cached directory when revalidation of that directory fails', async () => {
	let offline = false;
	const session = new DashboardSession(
		source({
			listTeams: async () => {
				if (offline) throw new Error('offline');
				return [{ number: 1, name: 'Cached team', branding: {} }];
			},
		}),
	);
	await session.ensureLoaded();
	offline = true;
	await session.refreshEvent();
	expect(session.rosterFailed).toBe(true);
	expect(session.roster?.[0].name).toBe('Cached team');
});

it('serializes delayed selection writes and only loads the latest selection', async () => {
	let selected = 'a';
	const gate = deferred<void>();
	const writes: string[] = [];
	const session = new DashboardSession(
		source({
			currentEvent: async () => event(selected),
			selectTournament: async (value) => {
				writes.push(value!.key);
				if (value!.key === 'b') await gate.promise;
				selected = value!.key;
			},
		}),
	);
	await session.ensureLoaded();
	const first = session.selectTournament(tournament('b'));
	await vi.waitFor(() => expect(writes).toEqual(['b']));
	const second = session.selectTournament(tournament('c'));
	expect(writes).toEqual(['b']);
	gate.resolve();
	await Promise.all([first, second]);
	expect(writes).toEqual(['b', 'c']);
	expect(selected).toBe('c');
	expect(session.event?.id).toBe('c');
	expect(session.standings[0].eventId).toBe('c');
});

it('ignores an older bootstrap failure after another event has loaded', async () => {
	const old = deferred<TeamStanding[]>();
	let selected = 'a',
		started = false;
	const session = new DashboardSession(
		source({
			currentEvent: async () => event(selected),
			selectTournament: async (t) => {
				selected = t!.key;
			},
			listStandings: async (id) => {
				if (id === 'a') {
					started = true;
					return old.promise;
				}
				return [row(id)];
			},
		}),
	);
	const pending = session.ensureLoaded();
	await vi.waitFor(() => expect(started).toBe(true));
	await session.selectTournament(tournament('b'));
	old.reject(new Error('old event unavailable'));
	await expect(pending).resolves.toBeUndefined();
	await session.ensureLoaded();
	expect(session.event?.id).toBe('b');
	expect(session.standings[0].eventId).toBe('b');
});
