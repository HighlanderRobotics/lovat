import type { ScheduledMatch } from '#lib/data/model.ts';

export type Lineup = [number, number, number];
export interface SandboxMatch {
	number: number;
	red: Lineup;
	blue: Lineup;
	surrogateTeams: number[];
}
export type Ratings = ReadonlyMap<number, number>;
export type Phase = 'all' | 'completed' | 'remaining';

interface ScheduleMatch {
	red: readonly number[];
	blue: readonly number[];
	surrogateTeams?: readonly number[];
}

export type Strength = {
	average: number | null;
	known: number;
	total: number;
};

export const limits = { teams: 150, appearances: 20 } as const;

export function parseRoster(input: string): number[] {
	const tokens = input
		.trim()
		.split(/[\s,;]+/)
		.filter(Boolean);
	const teams = tokens.map(Number);
	if (
		teams.some(
			(team, index) =>
				!/^\d+$/.test(tokens[index]) ||
				!Number.isSafeInteger(team) ||
				team < 1 ||
				team > 2147483647,
		)
	)
		throw new Error(
			'Enter positive team numbers separated by commas, spaces or newlines.',
		);
	if (new Set(teams).size !== teams.length)
		throw new Error('A team number appears more than once.');
	if (teams.length < 6 || teams.length > limits.teams)
		throw new Error('Choose 6–150 unique teams.');
	return teams;
}

/** Explicit user assumptions. No network reads; unknown entries remain missing. */
export function parseAssumedRatings(input: string): Map<number, number> {
	const result = new Map<number, number>();
	const lines = input
		.trim()
		.split(/\n+/)
		.filter((line) => line.trim());
	if (lines.length > limits.teams)
		throw new Error('At most 150 ratings are supported.');
	for (const line of lines) {
		const [teamText, scoreText, ...extra] = line.trim().split(/[\s,;]+/);
		const team = Number(teamText),
			score = Number(scoreText);
		if (
			!/^\d+$/.test(teamText) ||
			!Number.isSafeInteger(team) ||
			team < 1 ||
			team > 2147483647 ||
			!scoreText ||
			!/^\d+(?:\.\d+)?$/.test(scoreText) ||
			!Number.isFinite(score) ||
			score > 100000 ||
			extra.length
		)
			throw new Error(
				'Use one team number and non-negative score per line (e.g. 8033 120).',
			);
		if (result.has(team))
			throw new Error('A team rating appears more than once.');
		result.set(team, score);
	}
	return result;
}

export function qualifiedMatches(
	matches: readonly ScheduledMatch[],
	phase: Phase,
): ScheduledMatch[] {
	return matches.filter(
		(match) =>
			match.level === 'qualification' &&
			match.red.length === 3 &&
			match.blue.length === 3 &&
			new Set([...match.red, ...match.blue]).size === 6 &&
			(phase === 'all' ||
				(phase === 'completed'
					? match.phase === 'completed'
					: match.phase !== 'completed')),
	);
}

export function averageStrength(
	teams: readonly number[],
	ratings: Ratings,
): Strength {
	const values = teams.flatMap((team) => {
		const value = ratings.get(team);
		return value !== undefined && Number.isFinite(value) ? [value] : [];
	});
	return {
		average: values.length
			? values.reduce((sum, value) => sum + value, 0) / values.length
			: null,
		known: values.length,
		total: teams.length,
	};
}

/** A complete lineup has a sum. Partial evidence is shown separately, never filled with zero. */
export function allianceStrength(
	teams: readonly number[],
	ratings: Ratings,
): Strength {
	const strength = averageStrength(teams, ratings);
	return {
		...strength,
		average:
			strength.known === 3 && strength.total === 3 && new Set(teams).size === 3
				? strength.average! * 3
				: null,
	};
}

export function scheduleStrength(
	matches: readonly ScheduleMatch[],
	team: number,
	ratings: Ratings,
) {
	const partners: number[] = [];
	const opponents: number[] = [];
	let appearances = 0;
	for (const match of matches) {
		if (match.surrogateTeams?.includes(team)) continue;
		const red = match.red.includes(team);
		if (!red && !match.blue.includes(team)) continue;
		appearances++;
		partners.push(
			...(red ? match.red : match.blue).filter(
				(candidate) => candidate !== team,
			),
		);
		opponents.push(...(red ? match.blue : match.red));
	}
	return {
		team,
		appearances,
		partners: averageStrength(partners, ratings),
		opponents: averageStrength(opponents, ratings),
	};
}

type HypotheticalStanding = {
	team: number;
	appearances: number;
	modeled: number;
	wins: number;
	losses: number;
	ties: number;
	winFraction: number | null;
	rank: number | null;
};

/**
 * An explicitly game-neutral standings model. This is deterministic scenario
 * arithmetic, not official FMS ranking, RP calculation or win probability.
 * Suppress ranks until every team's counted schedule has complete estimates.
 */
export function hypotheticalStandings(
	matches: readonly SandboxMatch[],
	ratings: Ratings,
): HypotheticalStanding[] {
	const rows = new Map<number, HypotheticalStanding>();
	for (const match of matches) {
		const red = allianceStrength(match.red, ratings).average;
		const blue = allianceStrength(match.blue, ratings).average;
		for (const side of ['red', 'blue'] as const) {
			for (const team of match[side]) {
				if (match.surrogateTeams.includes(team)) continue;
				const row = rows.get(team) ?? {
					team,
					appearances: 0,
					modeled: 0,
					wins: 0,
					losses: 0,
					ties: 0,
					winFraction: null,
					rank: null,
				};
				rows.set(team, row);
				row.appearances++;
				if (red == null || blue == null) continue;
				row.modeled++;
				if (
					Math.abs(red - blue) <=
					1e-8 * Math.max(1, Math.abs(red), Math.abs(blue))
				)
					row.ties++;
				else if (side === 'red' ? red > blue : blue > red) row.wins++;
				else row.losses++;
			}
		}
	}
	const complete = [...rows.values()].every(
		(row) => row.modeled === row.appearances,
	);
	for (const row of rows.values())
		if (row.modeled) row.winFraction = (row.wins + row.ties / 2) / row.modeled;
	const sorted = [...rows.values()].sort((a, b) =>
		complete
			? b.winFraction! - a.winFraction! || a.team - b.team
			: a.team - b.team,
	);
	if (complete)
		for (let i = 0; i < sorted.length; i++)
			sorted[i].rank =
				i > 0 && sorted[i - 1].winFraction === sorted[i].winFraction
					? sorted[i - 1].rank
					: i + 1;
	return sorted;
}

function seededRandom(seed: number) {
	let state = seed >>> 0;
	return () => {
		state = (Math.imul(1664525, state) + 1013904223) >>> 0;
		return state / 0x100000000;
	};
}

/**
 * A deterministic planning heuristic, not an official FMS schedule generator.
 * Gives every team exactly the requested counted appearances, avoids duplicate
 * stations, prioritizes lower participation, then repeated pairings and color
 * imbalance. Surrogate assignments fill non-divisible final six-station groups.
 */
export function generateSchedule(
	roster: readonly number[],
	appearances: number,
	seed: number,
): SandboxMatch[] {
	if (
		roster.length < 6 ||
		roster.length > limits.teams ||
		new Set(roster).size !== roster.length ||
		roster.some(
			(team) => !Number.isSafeInteger(team) || team < 1 || team > 2147483647,
		) ||
		!Number.isInteger(appearances) ||
		appearances < 1 ||
		appearances > limits.appearances ||
		!Number.isInteger(seed) ||
		seed < 0 ||
		seed > 0xffffffff
	)
		throw new Error(
			'Choose 6–150 unique teams, 1–20 matches per team, and a valid seed.',
		);

	const random = seededRandom(seed);
	const priority = new Map(roster.map((team) => [team, random()]));
	const played = new Map(roster.map((team) => [team, 0]));
	const redCount = new Map(roster.map((team) => [team, 0]));
	const blueCount = new Map(roster.map((team) => [team, 0]));
	const assignments = new Map(roster.map((team) => [team, 0]));
	const pairs = new Map<string, number>();
	const pairKey = (a: number, b: number) => (a < b ? a + ':' + b : b + ':' + a);
	const meetings = (team: number, selected: readonly number[]) =>
		selected.reduce(
			(sum, member) => sum + (pairs.get(pairKey(team, member)) ?? 0),
			0,
		);
	const matches: SandboxMatch[] = [];
	let remaining = roster.length * appearances;

	while (remaining > 0) {
		const chosen: number[] = [];
		const surrogates: number[] = [];
		for (let station = 0; station < 6; station++) {
			const colorCount = station < 3 ? redCount : blueCount;
			const candidates = roster
				.filter((team) => !chosen.includes(team))
				.sort(
					(a, b) =>
						Number(played.get(a)! >= appearances) -
							Number(played.get(b)! >= appearances) ||
						played.get(a)! - played.get(b)! ||
						meetings(a, chosen) - meetings(b, chosen) ||
						colorCount.get(a)! - colorCount.get(b)! ||
						assignments.get(a)! - assignments.get(b)! ||
						priority.get(a)! - priority.get(b)!,
				);
			const team = candidates[0];
			chosen.push(team);
			if (played.get(team)! >= appearances) surrogates.push(team);
			else {
				played.set(team, played.get(team)! + 1);
				colorCount.set(team, colorCount.get(team)! + 1);
				remaining--;
			}
			assignments.set(team, assignments.get(team)! + 1);
			priority.set(team, random());
		}
		for (let i = 0; i < chosen.length; i++)
			for (let j = i + 1; j < chosen.length; j++) {
				const key = pairKey(chosen[i], chosen[j]);
				pairs.set(key, (pairs.get(key) ?? 0) + 1);
			}
		matches.push({
			number: matches.length + 1,
			red: chosen.slice(0, 3) as Lineup,
			blue: chosen.slice(3) as Lineup,
			surrogateTeams: surrogates,
		});
	}
	return matches;
}
