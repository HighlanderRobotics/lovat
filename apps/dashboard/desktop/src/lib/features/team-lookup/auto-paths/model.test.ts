import { describe, expect, it } from 'vitest';
import {
	AutoPath,
	AutoPathEventType as Event,
	AutoPathLocation as Zone,
	type AutoPathEvent,
	locationOffset,
} from '#lib/models/autoPath.ts';
import { GameMatchIdentity, MatchType } from '#lib/models/match.ts';
import {
	eventName,
	locationCounts,
	mappedLocation,
	playbackFrame,
	recordedOffset,
	summarizePaths,
	zoneName,
} from './model.ts';

const at = (
	location: Zone,
	type = Event.intake,
	timestamp = 0,
): AutoPathEvent => ({ location, type, timestamp });
const match = (n: number) =>
	new GameMatchIdentity(MatchType.qualifier, n, '2026test', 'Test event');
const make = (
	frequency: number,
	timeline: AutoPathEvent[],
	scores: number[] = [],
	matches: GameMatchIdentity[] = [],
) => new AutoPath(frequency, scores, timeline, matches);

describe('autonomous evidence view', () => {
	it('sorts route groups by reported observations, not unique matches, and never pairs report-score array with deduplicated match IDs', () => {
		const result = summarizePaths([
			make(1, [], [5], [match(3)]),
			make(
				4,
				[at(Zone.startHub)],
				[2, 4, 6, 8],
				[match(1), match(2), match(2)],
			),
		]);
		expect(
			result.map((row) => [row.frequency, row.matchLinks.length, row.average]),
		).toEqual([
			[4, 2, 5],
			[1, 1, 5],
		]);
		expect(result[0].matchLinks).toEqual([
			{ key: '2026test_qm1', label: 'Q1', tournament: 'Test event' },
			{ key: '2026test_qm2', label: 'Q2', tournament: 'Test event' },
		]);
	});
	it('leaves missing or invalid frequency and score values unavailable', () => {
		const [row] = summarizePaths([make(0, [], [NaN, -1, Infinity], [])]);
		expect(row.frequency).toBeNull();
		expect(row.average).toBeNull();
	});
	it('counts each explicitly mapped zone once per group, not by observation frequency or repeated motion', () => {
		const result = locationCounts([
			make(20, [
				at(Zone.startHub),
				at(Zone.hub),
				at(Zone.hub),
				at(Zone.none),
				at(99 as Zone),
			]),
			make(1, [at(Zone.hub), at(Zone.neutralZone)]),
		]);
		expect(result.map((row) => [row.location, row.groups])).toEqual([
			[Zone.hub, 2],
			[Zone.neutralZone, 1],
			[Zone.startHub, 1],
		]);
		expect(result[0].position).toEqual(locationOffset(Zone.hub));
	});
	it('shows discrete mapped locations, never guessing a position for an event without a location', () => {
		const timeline = [
			at(Zone.startHub, Event.startMatch),
			at(Zone.none, Event.startScoring, 1000),
			at(Zone.depot, Event.intake, 2000),
		];
		expect(playbackFrame(timeline, 0).position).toEqual(
			locationOffset(Zone.startHub),
		);
		const second = playbackFrame(timeline, 1);
		expect(second.position).toBeNull();
		expect(second.visited.map((row) => row.location)).toEqual([Zone.startHub]);
		expect(playbackFrame(timeline, 2).position).toEqual(
			locationOffset(Zone.depot),
		);
		expect(mappedLocation(at(99 as Zone))).toBeNull();
		expect(playbackFrame(timeline, 99).position).toBeNull();
	});
	it('preserves valid captured offsets and quantities instead of guessing unknowns', () => {
		expect(recordedOffset(1500)).toBe('1.5 s');
		expect(recordedOffset(NaN)).toBe('Offset unavailable');
		expect(zoneName(Zone.startHub)).toBe('Start · Hub');
		expect(zoneName(Zone.none)).toBe('Location unavailable');
		expect(
			eventName({ ...at(Zone.none, Event.stopScoring), quantity: 0 }),
		).toBe('Finished scoring · 0 fuel');
		expect(
			eventName({ ...at(Zone.none, Event.stopScoring), quantity: undefined }),
		).toBe('Finished scoring');
	});
});
