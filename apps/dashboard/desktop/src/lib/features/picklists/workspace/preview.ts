import {
	ROBOT_COVERAGE,
	ROBOT_IMMOBILE,
	type RobotSeries,
} from '#lib/api/comparison-types.ts';
import type { EventSchedule, TeamSummary } from '#lib/data/model.ts';
import { officialMatchScores } from '#lib/features/team-lookup/public-results.ts';
import { scoutingMetrics } from '#lib/features/strategy/comparison/model.ts';

/** Deliberately synthetic, deterministic observations for the fixture adapter only.
 * Published score snapshots supply alliance totals; the per-robot split is fictional.
 * Never pass this into a connected workspace or report submission.
 */
const noise = (team: number, match: number, salt: number) => {
	const x = Math.sin(team * 17.127 + match * 73.14 + salt * 41.7) * 43758.5453;
	return x - Math.floor(x);
};
const round = (n: number) => Math.round(n * 10) / 10;
export const sampleCriteria = [
	{ metric: 'scout:totalPoints', weight: 3 },
	{ metric: 'scout:autoPoints', weight: 2 },
	{ metric: 'scout:driverAbility', weight: 1 },
];
const noteExamples = [
	'Fast cycles; flexible routing',
	'Consistent auto, stable intake',
	'Good feeder option',
	'Check endgame timing',
	'Smooth under pressure',
	'Strong close-range scoring',
	'Can run either side',
	'Quick reloads, clean turns',
	'Reliable support robot',
	'Watch fuel management',
	'Good field awareness',
	'Flexible autonomous starts',
];

export function sampleNote(team: number): string {
	return noteExamples[Math.floor(noise(team, 0, 1) * noteExamples.length)];
}

export function makePicklistPreview(
	schedule: EventSchedule,
	roster: readonly TeamSummary[],
): { schedule: EventSchedule; series: RobotSeries } {
	const teams: Record<
		string,
		Record<string, Record<string, number | null>>
	> = Object.fromEntries(roster.map((t) => [String(t.number), {}]));
	const matches = schedule.matches.map((match) => {
		if (match.phase !== 'completed' || match.level !== 'qualification')
			return match;
		const official = officialMatchScores(
			schedule.eventId,
			match.number,
			match.level,
		);
		const strengths = (numbers: number[]) =>
			numbers.map(
				(team) =>
					0.2 + noise(team, 0, 3) * 1.8 + noise(team, match.number, 4) * 0.4,
			);
		const scores = {
			red: {
				score:
					official?.red ?? Math.round(50 + noise(1, match.number, 5) * 330),
				auto: match.scores?.red.auto ?? null,
			},
			blue: {
				score:
					official?.blue ?? Math.round(50 + noise(2, match.number, 5) * 330),
				auto: match.scores?.blue.auto ?? null,
			},
		};
		for (const side of ['red', 'blue'] as const) {
			const weights = strengths(match[side]);
			const sum = weights.reduce((a, b) => a + b, 0);
			for (const [index, team] of match[side].entries()) {
				if (!Object.hasOwn(teams, String(team))) continue;
				// A few missing observations exercise coverage instead of disguising unknown as zero.
				if (noise(team, match.number, 2) < 0.09) continue;
				const n = (salt: number) => noise(team, match.number, salt);
				const total = round((scores[side].score * weights[index]) / sum);
				const auto = round(total * (0.08 + n(6) * 0.18));
				const contact = Math.round(n(7) * 28),
					camping = Math.round(n(8) * 14);
				teams[String(team)][
					match.key + '_' + (index + (side === 'red' ? 0 : 3))
				] = {
					totalPoints: total,
					autoPoints: auto,
					teleopPoints: round(total - auto),
					fuelPerSecond: round(0.7 + n(9) * 5.5),
					accuracy: round(46 + n(10) * 51),
					volleysPerMatch: Math.round(2 + n(11) * 10),
					timeFeeding: Math.round(n(12) * 45),
					feedingRate: round(0.3 + n(13) * 4),
					feedsPerMatch: Math.round(n(14) * 8),
					driverAbility: Math.round(2 + n(15) * 3),
					contactDefenseTime: contact,
					defenseEffectiveness: Math.round(1 + n(16) * 4),
					campingDefenseTime: camping,
					totalDefenseTime: contact + camping,
					l1StartTime: Math.round(10 + n(17) * 15),
					l2StartTime: Math.round(15 + n(18) * 15),
					l3StartTime: Math.round(19 + n(19) * 15),
					autoClimbStartTime: Math.round(3 + n(20) * 10),
					totalFuelOutputted: round(total + n(21) * 35),
					outpostIntakes: Math.round(n(22) * 6),
					[ROBOT_IMMOBILE]: n(23) < 0.05 ? 100 : 0,
					[ROBOT_COVERAGE]: 1,
				};
			}
			if (scores[side].auto == null) {
				// A mock alliance auto value is illustrative, not an official snapshot.
				scores[side].auto = Math.round(scores[side].score * 0.16);
			}
		}
		return { ...match, scores };
	});
	return {
		schedule: { ...schedule, matches },
		series: {
			eventId: schedule.eventId,
			metricIds: scoutingMetrics.map((m) => m.id),
			verifiedOnly: false,
			teams,
		},
	};
}
