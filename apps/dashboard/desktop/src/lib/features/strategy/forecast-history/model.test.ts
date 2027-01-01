import { describe, expect, it } from 'vitest';
import {
	canCapture,
	captureForecast,
	evaluate,
	forecastPartition,
	parseOfficialSchedule,
	parseSnapshots,
	summarize,
	type OfficialMatch,
} from './model.ts';
const observedAt = Date.parse('2026-04-01T12:00:00Z');
const scheduled: OfficialMatch = {
	key: '2026example_qm3',
	label: 'Q3',
	status: 'SCHEDULED',
	observedAt,
	scheduledAt: observedAt + 600000,
	predictedStartAt: null,
	actualStartAt: null,
	postResultAt: null,
	red: [1, 2, 3],
	blue: [4, 5, 6],
	redScore: null,
	blueScore: null,
};
const prior = (
	number: number,
	extra: Partial<OfficialMatch> = {},
): OfficialMatch => ({
	...scheduled,
	key: '2026example_qm' + number,
	label: 'Q' + number,
	status: 'COMPLETED',
	scheduledAt: observedAt - 600000,
	actualStartAt: observedAt - 600000,
	postResultAt: observedAt - 300000,
	redScore: 120,
	blueScore: 90,
	...extra,
});
describe('verified pre-match official OPR snapshots', () => {
	it('requires future schedule, no actual time, no result or score', () => {
		expect(canCapture(scheduled)).toBe(true);
		for (const invalid of [
			{ ...scheduled, scheduledAt: null },
			{ ...scheduled, scheduledAt: observedAt },
			{ ...scheduled, predictedStartAt: observedAt - 1 },
			{ ...scheduled, actualStartAt: observedAt - 1 },
			{ ...scheduled, status: 'IN_PROGRESS' as const },
			{ ...scheduled, redScore: 0 },
			{ ...scheduled, postResultAt: observedAt + 1 },
		])
			expect(canCapture(invalid)).toBe(false);
	});
	it('uses only posted official results before capture and requires samples for all six', () => {
		const late = prior(4, {
			postResultAt: observedAt + 1000,
			redScore: 500,
			blueScore: 0,
		});
		const snapshot = captureForecast(
			'2026example',
			[prior(1), prior(2), late, scheduled],
			scheduled.key,
		);
		expect(snapshot).toMatchObject({
			trainingMatches: 2,
			minimumAppearances: 2,
			redEstimate: 120,
			blueEstimate: 90,
			capturedAt: observedAt,
		});
		expect(() =>
			captureForecast(
				'2026example',
				[prior(1), late, scheduled],
				scheduled.key,
			),
		).toThrow('two completed');
		expect(() =>
			captureForecast(
				'2026example',
				[prior(1), prior(2), { ...scheduled, status: 'COMPLETED' }],
				scheduled.key,
			),
		).toThrow('no longer');
	});
	it('does not backfill or compare changed lineups, late or unverifiable captures', () => {
		const snapshot = captureForecast(
			'2026example',
			[prior(1), prior(2), scheduled],
			scheduled.key,
		);
		const official = {
			...scheduled,
			status: 'COMPLETED' as const,
			observedAt: observedAt + 800000,
			actualStartAt: observedAt + 600000,
			postResultAt: observedAt + 700000,
			redScore: 100,
			blueScore: 110,
		};
		expect(evaluate(snapshot, official)).toEqual({
			status: 'scored',
			actualRed: 100,
			actualBlue: 110,
			redError: 20,
			blueError: -20,
			marginError: 40,
		});
		expect(evaluate(snapshot, { ...official, red: [1, 2, 7] })).toEqual({
			status: 'lineup changed',
		});
		expect(evaluate(snapshot, { ...official, actualStartAt: null })).toEqual({
			status: 'timing unverified',
		});
		expect(
			evaluate(snapshot, { ...official, actualStartAt: observedAt }),
		).toEqual({ status: 'not pre-match' });
		expect(
			evaluate(snapshot, { ...official, postResultAt: observedAt + 900000 }),
		).toEqual({ status: 'timing unverified' });
		expect(evaluate(snapshot, { ...official, redScore: null })).toEqual({
			status: 'result unavailable',
		});
		expect(
			summarize([evaluate(snapshot, official), evaluate(snapshot, scheduled)]),
		).toEqual({ count: 1, mae: 20, marginMae: 40, bias: 0 });
	});
	it('validates device history, never mixes event/account/team/API partitions', () => {
		const snapshot = captureForecast(
			'2026example',
			[prior(1), prior(2), scheduled],
			scheduled.key,
		);
		expect(
			parseSnapshots(
				[
					snapshot,
					snapshot,
					{ ...snapshot, event: 'different' },
					{ ...snapshot, method: 'private' },
				],
				'2026example',
			),
		).toEqual([snapshot]);
		const scope = forecastPartition(
			'https://alpha.example',
			'account',
			8033,
			'2026example',
		);
		expect(
			forecastPartition('https://prod.example', 'account', 8033, '2026example'),
		).not.toBe(scope);
		expect(
			forecastPartition(
				'https://alpha.example',
				'other account',
				8033,
				'2026example',
			),
		).not.toBe(scope);
		expect(
			forecastPartition(
				'https://alpha.example',
				'account',
				8433,
				'2026example',
			),
		).not.toBe(scope);
		expect(
			forecastPartition('https://alpha.example', 'account', 8033, '2026other'),
		).not.toBe(scope);
	});
	it('parses only explicit server timing and discards private scout records', () => {
		const raw = {
			matchNumber: 3,
			finished: false,
			official: {
				key: scheduled.key,
				level: 'QUALIFICATION',
				status: 'SCHEDULED',
				observedAt: new Date(observedAt).toISOString(),
				scheduledAt: new Date(scheduled.scheduledAt!).toISOString(),
				predictedStartAt: null,
				actualStartAt: null,
				postResultAt: null,
			},
			scores: { red: { score: null }, blue: { score: null } },
			...Object.fromEntries(
				[1, 2, 3, 4, 5, 6].map((team) => [
					'team' + team,
					{ number: team, scouters: [{ name: 'private' }], externalReports: 5 },
				]),
			),
		};
		expect(parseOfficialSchedule([raw])).toEqual([scheduled]);
		expect(() =>
			parseOfficialSchedule([{ ...raw, official: undefined }]),
		).toThrow('unavailable');
		expect(() =>
			parseOfficialSchedule([
				{ ...raw, official: { ...raw.official, actualStartAt: 'invalid' } },
			]),
		).toThrow('unavailable');
	});
});
