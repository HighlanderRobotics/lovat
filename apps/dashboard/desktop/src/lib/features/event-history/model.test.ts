import { describe, expect, it } from 'vitest';
import type { EventSchedule, ScheduledMatch } from '#lib/data/model.ts';
import {
	eventYear,
	filterHistoryEvents,
	parseHistoryEvent,
	playoffRows,
	providerLinks,
} from './model.ts';

const sample = {
	key: '2026casnf',
	name: 'San Francisco District',
	seasonYear: 2026,
	startDate: '2026-03-14T00:00:00.000Z',
	endDate: '2026-03-15T00:00:00.000Z',
	location: 'SF',
	isParticipant: true,
	districtSeasonKey: '2026ca',
	officialDataUpdatedAt: '2026-03-16T03:00:00.000Z',
	awards: [
		{
			name: 'Winner',
			type: 1,
			recipients: [
				{ teamNumber: 8033, name: null },
				{ teamNumber: null, name: 'Public awardee' },
			],
		},
	],
	allianceSelections: [
		{ teams: [8033, 8433, 1678], backup: { in: 254, out: 8433 } },
	],
	officialRankings: {
		rankings: [
			{
				teamNumber: 8033,
				rank: 1,
				matchesPlayed: 12,
				record: { wins: 10, losses: 2, ties: 0 },
			},
		],
	},
};
describe('event history catalog', () => {
	it('parses official awards, pick order, backup substitutions and rankings from imported records', () => {
		const event = parseHistoryEvent(sample)!;
		expect(event.awards).toEqual(sample.awards);
		expect(event.alliances).toEqual(sample.allianceSelections);
		expect(event.rankings).toEqual(sample.officialRankings.rankings);
		expect(event.startDate).toBe('2026-03-14');
		expect(event.officialUpdatedAt).toBe(sample.officialDataUpdatedAt);
		expect(providerLinks(event)).toEqual([
			{
				label: 'Event on The Blue Alliance',
				url: 'https://www.thebluealliance.com/event/2026casnf',
			},
			{
				label: 'Event on Match13',
				url: 'https://www.match13.com/event/2026casnf',
			},
			{
				label: 'District on The Blue Alliance',
				url: 'https://www.thebluealliance.com/district/2026ca',
			},
			{
				label: 'District on Match13',
				url: 'https://www.match13.com/district/ca?year=2026',
			},
		]);
	});
	it('distinguishes missing/invalid snapshots from known-empty published arrays', () => {
		expect(parseHistoryEvent({ key: '2026x', name: 'Other' })).toMatchObject({
			awards: null,
			rankings: null,
			alliances: null,
		});
		expect(
			parseHistoryEvent({
				...sample,
				awards: [],
				allianceSelections: [],
				officialRankings: { rankings: [] },
			}),
		).toMatchObject({ awards: [], rankings: [], alliances: [] });
		expect(
			parseHistoryEvent({
				...sample,
				awards: [
					{
						name: 'broken',
						type: 1,
						recipients: [{ teamNumber: 0, name: null }],
					},
				],
			})?.awards,
		).toBeNull();
		expect(
			parseHistoryEvent({
				...sample,
				officialRankings: {
					rankings: [
						{ teamNumber: 8033, rank: 0, matchesPlayed: 12, record: null },
					],
				},
			})?.rankings,
		).toBeNull();
		expect(
			parseHistoryEvent({ ...sample, key: 'https://evil.example' }),
		).toBeNull();
		expect(
			providerLinks(
				parseHistoryEvent({
					...sample,
					key: '2026_internal',
					districtSeasonKey: '2025ca',
				})!,
			),
		).toEqual([]);
		expect(eventYear('x2026none')).toBeNull();
	});
	it('filters and sorts by event participation, name and date without mutating the catalog', () => {
		const a = parseHistoryEvent(sample)!;
		const b = parseHistoryEvent({
			...sample,
			key: '2026other',
			name: 'Other',
			startDate: '2026-01-01',
			isParticipant: false,
		})!;
		const events = [b, a];
		expect(filterHistoryEvents(events, '', false)).toEqual([a, b]);
		expect(filterHistoryEvents(events, 'SF', true)).toEqual([a]);
		expect(filterHistoryEvents(events, 'Other', true)).toEqual([]);
		expect(events).toEqual([b, a]);
	});
});
it('uses stored final playoff scores only and never assumes a nonfinal match is live', () => {
	const match: ScheduledMatch = {
		key: 'e_em1',
		label: 'E1',
		number: 1,
		level: 'elimination',
		phase: 'completed',
		red: [8033, 8433],
		blue: [1678, 254],
		startTime: null,
		redStations: [],
		blueStations: [],
		scores: { red: { score: 0, auto: null }, blue: { score: 125, auto: null } },
	};
	const schedule: EventSchedule = {
		eventId: 'e',
		breaks: [],
		matches: [
			match,
			{ ...match, key: 'e_em2', phase: 'in-progress', number: 2 },
			{ ...match, key: 'e_qm1', level: 'qualification' },
		],
	};
	expect(
		playoffRows(schedule, 'e', '8033').map((row) => [
			row.key,
			row.redScore,
			row.blueScore,
			row.status,
		]),
	).toEqual([
		['e_em1', 0, 125, 'Final'],
		['e_em2', null, null, 'Not final'],
	]);
	expect(playoffRows(schedule, 'e', '3')).toEqual([]);
	expect(() => playoffRows(schedule, 'other')).toThrow('did not match');
});
