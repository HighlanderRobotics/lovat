import { rules2026 } from '@lovat/games/2026';
import type {
	RankSimulationData,
	RankSimulationMatch,
	RankSimulationOutcome,
} from '@lovat/contracts';
import type { EventSchedule, TeamStanding } from '#lib/data/model.ts';
import { matchScoreboard } from '#lib/features/reports/matchScoreboard.ts';

export type Overrides = Readonly<Record<string, RankSimulationOutcome>>;
type Side = 'red' | 'blue';
export type SimulatedTeam = {
	teamNumber: number;
	rank: number | null;
	rankingPoints: number;
	wins: number;
	losses: number;
	ties: number;
	played: number;
	missing: number;
	combinedScore: number;
	scoreCount: number;
	highScore: number;
};

const winPoints = (outcome: RankSimulationOutcome, color: Side) =>
	outcome === 'tie'
		? rules2026.ranking.tie
		: outcome === color
			? rules2026.ranking.win
			: 0;

export function resolveOutcome(
	match: RankSimulationMatch,
	overrides: Overrides,
) {
	return match.completed
		? match.outcome
		: (overrides[match.key] ?? match.outcome);
}

export const rankingScore = (row: SimulatedTeam) =>
	row.played ? row.rankingPoints / row.played : null;

/** Pure, synchronous and independent of IO. A scenario never mutates event data. */
export function simulateRanks(
	matches: readonly RankSimulationMatch[],
	overrides: Overrides = {},
) {
	const rows = new Map<number, SimulatedTeam>();
	const row = (teamNumber: number) => {
		let current = rows.get(teamNumber);
		if (!current) {
			current = {
				teamNumber,
				rank: null,
				rankingPoints: 0,
				wins: 0,
				losses: 0,
				ties: 0,
				played: 0,
				missing: 0,
				combinedScore: 0,
				scoreCount: 0,
				highScore: 0,
			};
			rows.set(teamNumber, current);
		}
		return current;
	};
	let incompleteMatches = 0;
	for (const match of matches) {
		const outcome = resolveOutcome(match, overrides);
		if (
			!outcome ||
			match.red.rankingPoints === null ||
			match.blue.rankingPoints === null ||
			match.red.score === null ||
			match.blue.score === null
		)
			incompleteMatches++;
		for (const color of ['red', 'blue'] as const) {
			const side = match[color];
			for (const number of side.teams) {
				const team = row(number);
				if (match.surrogateTeams?.includes(number)) continue;
				if (!outcome) {
					team.missing++;
					continue;
				}
				const base = winPoints(outcome, color);
				if (match.completed && match.disqualifiedTeams?.includes(number)) {
					team.played++;
					team.losses++;
					team.scoreCount++;
					continue;
				}
				// Unknown bonus RPs are not invented. The known win/tie points
				// are still useful for a manual what-if, marked as incomplete.
				team.rankingPoints += match.completed
					? (side.rankingPoints ?? base)
					: (side.rankingPoints ?? 0) + base;
				team.played++;
				if (side.score !== null) {
					team.combinedScore += side.score;
					team.scoreCount++;
					team.highScore = Math.max(team.highScore, side.score);
				}
				if (side.rankingPoints === null || side.score === null) team.missing++;
				if (outcome === 'tie') team.ties++;
				else if (outcome === color) team.wins++;
				else team.losses++;
			}
		}
	}
	const average = (r: SimulatedTeam) => r.combinedScore / (r.scoreCount || 1);
	// FMS ranks by average RP over eligible matches. Lovat’s projected scores
	// approximate the official season tiebreakers, which are not all modeled.
	const ordered = [...rows.values()].sort(
		(a, b) =>
			Number(b.played > 0) - Number(a.played > 0) ||
			(rankingScore(b) ?? 0) - (rankingScore(a) ?? 0) ||
			average(b) - average(a) ||
			b.highScore - a.highScore ||
			a.teamNumber - b.teamNumber,
	);
	for (let i = 0; i < ordered.length; i++)
		if (ordered[i].played > 0) ordered[i].rank = i + 1;
	return { rows: ordered, incompleteMatches };
}

export type MatchRankImpact = {
	red: number;
	tie: number;
	blue: number;
	best: number;
	worst: number;
	spread: number;
};

/**
 * Change one remaining match at a time while retaining every other scenario
 * override. This is sensitivity analysis, not a probability or rank interval:
 * projected scores and bonus RP stay fixed.
 */
export function matchRankImpacts(
	matches: readonly RankSimulationMatch[],
	overrides: Overrides,
	teamNumber: number,
): ReadonlyMap<string, MatchRankImpact> {
	const impacts = new Map<string, MatchRankImpact>();
	if (!Number.isInteger(teamNumber) || teamNumber <= 0) return impacts;
	for (const match of matches) {
		if (match.completed) continue;
		const rank = (outcome: RankSimulationOutcome) =>
			simulateRanks(matches, { ...overrides, [match.key]: outcome }).rows.find(
				(row) => row.teamNumber === teamNumber,
			)?.rank;
		const red = rank('red'),
			tie = rank('tie'),
			blue = rank('blue');
		if (red == null || tie == null || blue == null) continue;
		const best = Math.min(red, tie, blue);
		const worst = Math.max(red, tie, blue);
		impacts.set(match.key, {
			red,
			tie,
			blue,
			best,
			worst,
			spread: worst - best,
		});
	}
	return impacts;
}

export type FocusedScenario = {
	label: 'Win all' | 'Tie all' | 'Lose all';
	overrides: Overrides;
	rank: number | null;
	rankingPoints: number | null;
	changedMatches: number;
};

/**
 * Deterministic all-wins/ties/losses stress cases, not probabilities and not
 * guaranteed global rank extrema. Other matches and all score/bonus assumptions
 * stay fixed. Only counted remaining matches for the focus team are eligible.
 */
export function focusedTeamScenarios(
	matches: readonly RankSimulationMatch[],
	overrides: Overrides,
	team: number,
): FocusedScenario[] {
	const remaining = matches.filter(
		(match) =>
			!match.completed &&
			!match.surrogateTeams?.includes(team) &&
			(match.red.teams.includes(team) || match.blue.teams.includes(team)),
	);
	if (!remaining.length) return [];
	return (['Win all', 'Tie all', 'Lose all'] as const).map((label) => {
		const next = { ...overrides };
		for (const match of remaining) {
			const own = match.red.teams.includes(team) ? 'red' : 'blue';
			next[match.key] =
				label === 'Tie all'
					? 'tie'
					: label === 'Win all'
						? own
						: own === 'red'
							? 'blue'
							: 'red';
		}
		const result = simulateRanks(matches, next).rows.find(
			(row) => row.teamNumber === team,
		);
		return {
			label,
			overrides: next,
			rank: result?.rank ?? null,
			rankingPoints: result?.played ? result.rankingPoints : null,
			changedMatches: remaining.length,
		};
	});
}

/** The established explicit mock adapter uses sample standings, never live data. */
export function demoRankSimulation(
	schedule: EventSchedule,
	standings: TeamStanding[],
): RankSimulationData {
	const averageScores = new Map(
		standings.map((row) => [row.team.number, row.averageScore]),
	);
	const matches: RankSimulationMatch[] = [];
	for (const match of schedule.matches) {
		if (
			match.level !== 'qualification' ||
			match.red.length !== 3 ||
			match.blue.length !== 3
		)
			continue;
		const completed = match.phase === 'completed';
		const actual = matchScoreboard(schedule.eventId, match);
		const side = (color: Side) => {
			const teams = match[color];
			const samples = teams.map((team) => averageScores.get(team));
			const projection = samples.every((value) => value != null)
				? samples.reduce<number>((sum, value) => sum + (value ?? 0), 0) / 3
				: null;
			const score = completed ? actual[color].score : projection;
			return {
				teams,
				score,
				rankingPoints:
					score == null
						? null
						: completed
							? null
							: rules2026.ranking.scoreBonusThresholds.filter(
									(threshold) => score >= threshold,
								).length,
			};
		};
		const red = side('red'),
			blue = side('blue');
		const outcome =
			red.score == null || blue.score == null
				? null
				: red.score === blue.score
					? 'tie'
					: red.score > blue.score
						? 'red'
						: 'blue';
		if (completed && outcome) {
			for (const color of ['red', 'blue'] as const) {
				const flags = actual[color].bonuses;
				if (flags)
					(color === 'red' ? red : blue).rankingPoints =
						winPoints(outcome, color) + flags.filter(Boolean).length;
			}
		}
		matches.push({
			key: match.key,
			number: match.number,
			completed,
			outcome,
			red,
			blue,
		});
	}
	return { season: 2026, eventId: schedule.eventId, matches };
}
