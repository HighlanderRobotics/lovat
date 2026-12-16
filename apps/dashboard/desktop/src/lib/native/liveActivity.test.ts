import { describe, expect, it } from 'vitest';
import { activityState, syncLiveActivity } from '#lib/native/liveActivity.ts';
import { createMockDataSource } from '#lib/data/mock/source.ts';
import type { EventSummary, MatchStatus } from '#lib/data/model.ts';

const event: EventSummary = { id: 'e', name: 'Test Event', team: 8033 };
const match = (number: number, red: number[], blue: number[]) => ({
	key: `e_qm${number}`,
	label: `Q${number}`,
	number,
	red,
	blue,
	startTime: 1000 + number,
});

describe('activityState', () => {
	it('describes the next match from the followed team’s side', () => {
		const status: MatchStatus = {
			eventId: 'e',
			team: 8033,
			now: match(55, [1, 2, 3], [4, 5, 6]),
			next: match(57, [10, 11, 12], [4159, 8033, 841]),
		};
		expect(activityState(event, status, 99)).toEqual({
			eventName: 'Test Event',
			nowMatch: 'Q55',
			next: {
				label: 'Q57',
				alliance: 'blue',
				partners: [4159, 841],
				opponents: [10, 11, 12],
				startTime: 1057,
			},
			updatedAt: 99,
		});
	});

	it('handles red alliances and an unknown current match', () => {
		const status: MatchStatus = {
			eventId: 'e',
			team: 8033,
			now: null,
			next: match(60, [8033, 1, 2], [3, 4, 5]),
		};
		expect(activityState(event, status)).toMatchObject({
			nowMatch: null,
			next: { alliance: 'red', partners: [1, 2], opponents: [3, 4, 5] },
		});
	});

	it('returns null, ending the activity, when there is no next match for the team', () => {
		const done: MatchStatus = {
			eventId: 'e',
			team: 8033,
			now: null,
			next: null,
		};
		expect(activityState(event, done)).toBeNull();
		const notPlaying: MatchStatus = {
			...done,
			next: match(60, [1, 2, 3], [4, 5, 6]),
		};
		expect(activityState(event, notPlaying)).toBeNull();
	});

	it('does nothing outside the Tauri app', async () => {
		const status: MatchStatus = {
			eventId: 'e',
			team: 8033,
			now: null,
			next: null,
		};
		await expect(syncLiveActivity(event, status)).resolves.toBeUndefined();
	});
});

describe('mock match status', () => {
	it('follows the event team to its next published qualification', async () => {
		const data = createMockDataSource();
		const current = await data.currentEvent();
		const status = await data.matchStatus(current.id);
		expect(status.team).toBe(8033);
		expect(status.now?.label).toBe('Q55');
		expect(status.next).toMatchObject({
			label: 'Q57',
			blue: [4159, 8033, 841],
		});
		// Seven minutes per match after the one on the field.
		expect(status.next!.startTime! - status.now!.startTime!).toBe(14 * 60);
	});

	it('has no matches in the empty scenario or for another event', async () => {
		const empty = createMockDataSource({ scenario: 'empty' });
		const current = await empty.currentEvent();
		expect(await empty.matchStatus(current.id)).toMatchObject({
			now: null,
			next: null,
		});
		const data = createMockDataSource();
		expect((await data.matchStatus('other')).next).toBeNull();
	});
});

it('does not follow a demo team or announce inferred live play', () => {
	const next = match(5, [8033, 1, 2], [3, 4, 5]);
	expect(
		activityState(event, { eventId: 'e', team: null, now: null, next }),
	).toBeNull();
	expect(
		activityState(event, {
			eventId: 'e',
			team: 8033,
			now: match(4, [1, 2, 3], [4, 5, 6]),
			next,
			nowConfirmed: false,
		})?.nowMatch,
	).toBeNull();
});
