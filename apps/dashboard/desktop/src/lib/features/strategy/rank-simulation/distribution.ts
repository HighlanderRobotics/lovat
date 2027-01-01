import { rules2026 } from '@lovat/games/2026';
import type { RankSimulationMatch } from '@lovat/contracts';
import type { OfficialMatch } from '../forecast-history/model.ts';
import type { Overrides } from './model.ts';

const minimumCalibration = 12;
const minimumHoldout = 12;
const trials = 2000;
const outcomes = ['red', 'tie', 'blue'] as const;
type Outcome = (typeof outcomes)[number];
type Pair = [number, number];
type TrainingRow = {
	match: RankSimulationMatch;
	start: number;
	posted: number;
	scores: Pair;
	bonus: Pair;
	outcome: Outcome;
};
type Residual = {
	posted: number;
	estimate: Pair;
	error: Pair;
	bonus: Pair;
	outcome: Outcome;
};
type Sample = { scores: Pair; bonus: Pair; outcome: Outcome };
type Range = { best: number; worst: number };
export type SeedDistribution = {
	team: number;
	mean: Pair;
	topEight: Pair;
	firstSeed: Pair;
	atRank: Pair[];
};

const winRp = (outcome: Outcome, side: 'red' | 'blue') =>
	outcome === 'tie'
		? rules2026.ranking.tie
		: outcome === side
			? rules2026.ranking.win
			: 0;
const scoreOutcome = (scores: Pair): Outcome =>
	scores[0] === scores[1] ? 'tie' : scores[0] > scores[1] ? 'red' : 'blue';
const scoreValid = (score: unknown): score is number =>
	typeof score === 'number' && Number.isSafeInteger(score) && score >= 0;
const same = (left: number[], right: number[]) =>
	[...left].sort((a, b) => a - b).join(',') ===
	[...right].sort((a, b) => a - b).join(',');
function lineupValid(match: RankSimulationMatch) {
	const teams = [...match.red.teams, ...match.blue.teams];
	return (
		match.red.teams.length === 3 &&
		match.blue.teams.length === 3 &&
		new Set(teams).size === 6 &&
		teams.every((team) => Number.isSafeInteger(team) && team > 0) &&
		[...(match.surrogateTeams ?? []), ...(match.disqualifiedTeams ?? [])].every(
			(team) => teams.includes(team),
		)
	);
}

/** Official RP only. Win/tie worth 3/1; 2026 has three possible bonus RPs.
 * We never infer bonuses from TOTAL score thresholds (tower and fuel differ).
 */
function recordedRP(match: RankSimulationMatch): Pair {
	const { outcome, red, blue } = match;
	if (
		!outcome ||
		!scoreValid(red.rankingPoints) ||
		!scoreValid(blue.rankingPoints)
	)
		throw new Error('An official completed match is missing ranking points.');
	const bonus: Pair = [
		red.rankingPoints - winRp(outcome, 'red'),
		blue.rankingPoints - winRp(outcome, 'blue'),
	];
	if (bonus.some((value) => value < 0 || value > 3))
		throw new Error(
			'Official ranking points do not match the supported 2026 rules.',
		);
	return [red.rankingPoints, blue.rankingPoints];
}

function trainingRows(
	matches: readonly RankSimulationMatch[],
	official: readonly OfficialMatch[],
) {
	const timing = new Map(official.map((row) => [row.key, row]));
	const rows: TrainingRow[] = [];
	for (const match of matches) {
		if (!match.completed) continue;
		const rp = recordedRP(match);
		const row = timing.get(match.key);
		if (
			!row ||
			row.status !== 'COMPLETED' ||
			!same(row.red, match.red.teams) ||
			!same(row.blue, match.blue.teams) ||
			row.actualStartAt == null ||
			row.postResultAt == null ||
			row.actualStartAt > row.postResultAt ||
			row.postResultAt > row.observedAt ||
			!scoreValid(row.redScore) ||
			!scoreValid(row.blueScore) ||
			row.redScore !== match.red.score ||
			row.blueScore !== match.blue.score
		)
			throw new Error(
				'Official results and match timing are incomplete or out of sync. Refresh and try again.',
			);
		// Do not fit score/ranking relationships to a disqualified alliance.
		const scores: Pair = [row.redScore, row.blueScore];
		if (
			match.disqualifiedTeams?.length ||
			scoreOutcome(scores) !== match.outcome
		)
			continue;
		const outcome = match.outcome!;
		rows.push({
			match,
			start: row.actualStartAt,
			posted: row.postResultAt,
			scores,
			bonus: [rp[0] - winRp(outcome, 'red'), rp[1] - winRp(outcome, 'blue')],
			outcome,
		});
	}
	return rows.sort(
		(a, b) => a.start - b.start || a.match.key.localeCompare(b.match.key),
	);
}

/** Ridge OPR shrunk toward this event's observed average robot contribution.
 * No evidence from another event or season: team numbers may map to a different
 * robot, and earlier games have different point scales.
 */
function fit(rows: readonly TrainingRow[]) {
	const teams = [
		...new Set(
			rows.flatMap((r) => [...r.match.red.teams, ...r.match.blue.teams]),
		),
	];
	const index = new Map(teams.map((team, i) => [team, i]));
	const count = teams.length;
	const mean =
		rows.reduce((sum, r) => sum + r.scores[0] + r.scores[1], 0) /
		(6 * rows.length || 1);
	const matrix = teams.map(() => new Float64Array(count + 1));
	const appearances = new Map<number, number>();
	for (const row of rows)
		for (const [i, side] of (['red', 'blue'] as const).entries()) {
			const slots = row.match[side].teams.map((team) => index.get(team)!);
			for (const a of slots) {
				for (const b of slots) matrix[a][b]++;
				matrix[a][count] += row.scores[i] - 3 * mean;
			}
			for (const team of row.match[side].teams)
				appearances.set(team, (appearances.get(team) ?? 0) + 1);
		}
	for (let i = 0; i < count; i++) matrix[i][i] += 2;
	for (let i = 0; i < count; i++)
		for (let row = i + 1; row < count; row++) {
			const factor = matrix[row][i] / matrix[i][i];
			for (let col = i + 1; col <= count; col++)
				matrix[row][col] -= factor * matrix[i][col];
		}
	const ratings = new Float64Array(count);
	for (let i = count - 1; i >= 0; i--) {
		let value = matrix[i][count];
		for (let j = i + 1; j < count; j++) value -= matrix[i][j] * ratings[j];
		ratings[i] = value / matrix[i][i];
	}
	function estimate(match: RankSimulationMatch): Pair | null {
		if (
			[...match.red.teams, ...match.blue.teams].some(
				(team) => (appearances.get(team) ?? 0) < 2,
			)
		)
			return null;
		return ['red', 'blue'].map((side) =>
			Math.max(
				0,
				match[side as 'red' | 'blue'].teams.reduce(
					(sum, team) => sum + mean + ratings[index.get(team)!],
					0,
				),
			),
		) as Pair;
	}
	return { estimate, appearances, mean };
}

function samples(estimate: Pair, calibration: readonly Residual[]): Sample[] {
	// Paired residuals preserve the observed red/blue dependence and bonus counts;
	// score-proximity neighbors avoid mixing radically different scoring matches.
	return [...calibration]
		.sort(
			(a, b) =>
				Math.abs(a.estimate[0] - estimate[0]) +
				Math.abs(a.estimate[1] - estimate[1]) -
				Math.abs(b.estimate[0] - estimate[0]) -
				Math.abs(b.estimate[1] - estimate[1]),
		)
		.slice(0, Math.max(minimumCalibration, Math.ceil(calibration.length / 2)))
		.map((row) => {
			const scores: Pair = [
				Math.max(0, Math.round(estimate[0] + row.error[0])),
				Math.max(0, Math.round(estimate[1] + row.error[1])),
			];
			return { scores, bonus: row.bonus, outcome: scoreOutcome(scores) };
		});
}

function brier(prob: number[], actual: Outcome) {
	return prob.reduce(
		(sum, value, i) => sum + (value - Number(outcomes[i] === actual)) ** 2,
		0,
	);
}
function frequencies(values: readonly Outcome[]) {
	return outcomes.map(
		(outcome) =>
			values.filter((value) => value === outcome).length / values.length,
	);
}

export function calibrate(
	matches: readonly RankSimulationMatch[],
	official: readonly OfficialMatch[],
) {
	const rows = trainingRows(matches, official);
	const split = Math.floor(rows.length * 0.7);
	const calibration: Residual[] = [];
	const validation: {
		model: number;
		naive: number;
		absError: number;
		baselineError: number;
		bonusError: number;
	}[] = [];
	for (const [i, row] of rows.entries()) {
		// Strictly pre-start information; simultaneous and unposted matches excluded.
		const prior = rows.slice(0, i).filter((other) => other.posted < row.start);
		if (prior.length < 8) continue;
		const model = fit(prior);
		const estimate = model.estimate(row.match);
		if (!estimate) continue;
		if (i < split) {
			// Record one paired residual per eligible calibration match.
			calibration.push({
				posted: row.posted,
				estimate,
				error: [row.scores[0] - estimate[0], row.scores[1] - estimate[1]],
				bonus: row.bonus,
				outcome: row.outcome,
			});
			continue;
		}
		// Held-out labels never enter the residual sample bank.
		const available = calibration.filter((other) => other.posted < row.start);
		if (available.length < minimumCalibration) continue;
		const draws = samples(estimate, available);
		const p = frequencies(draws.map((draw) => draw.outcome));
		const naive = frequencies(available.map((r) => r.outcome));
		const meanScore: Pair = [0, 0],
			meanBonus: Pair = [0, 0];
		for (const draw of draws)
			for (const side of [0, 1] as const) {
				meanScore[side] += draw.scores[side] / draws.length;
				meanBonus[side] += draw.bonus[side] / draws.length;
			}
		validation.push({
			model: brier(p, row.outcome),
			naive: brier(naive, row.outcome),
			absError:
				(Math.abs(meanScore[0] - row.scores[0]) +
					Math.abs(meanScore[1] - row.scores[1])) /
				2,
			baselineError:
				(Math.abs(3 * model.mean - row.scores[0]) +
					Math.abs(3 * model.mean - row.scores[1])) /
				2,
			bonusError:
				(Math.abs(meanBonus[0] - row.bonus[0]) +
					Math.abs(meanBonus[1] - row.bonus[1])) /
				2,
		});
	}
	if (
		calibration.length < minimumCalibration ||
		validation.length < minimumHoldout
	)
		throw new Error(
			'Need at least 12 eligible rolling forecasts for calibration and 12 chronological holdout forecasts. More official results are needed.',
		);
	const avg = (metric: keyof (typeof validation)[number]) =>
		validation.reduce((sum, row) => sum + row[metric], 0) / validation.length;
	return {
		rows,
		calibration,
		validated: validation.length,
		brier: avg('model'),
		baselineBrier: avg('naive'),
		scoreMae: avg('absError'),
		baselineScoreMae: avg('baselineError'),
		bonusMae: avg('bonusError'),
	};
}

/** Exact RP/match ordering with conservative bounds for unavailable FMS tie
 * breakers. A tie group spans every rank it could occupy, rather than inventing
 * a random/score/team-number ordering or claiming exact captain odds.
 */
function rankRanges(
	points: Map<number, { rp: number; played: number }>,
): Map<number, Range> {
	const ordered = [...points.entries()]
		.filter(([, row]) => row.played > 0)
		.sort(([, a], [, b]) => b.rp * a.played - a.rp * b.played);
	const ranges = new Map<number, Range>();
	for (let start = 0; start < ordered.length;) {
		let end = start + 1;
		const [, a] = ordered[start];
		while (
			end < ordered.length &&
			a.rp * ordered[end][1].played === ordered[end][1].rp * a.played
		)
			end++;
		for (let i = start; i < end; i++)
			ranges.set(ordered[i][0], { best: start + 1, worst: end });
		start = end;
	}
	return ranges;
}
const seeded = (seed: number) => () => {
	seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
	return seed / 4294967296;
};

export function seedDistribution(
	matches: readonly RankSimulationMatch[],
	official: readonly OfficialMatch[],
	overrides: Overrides = {},
	focus?: number,
) {
	if (
		!matches.length ||
		matches.length > 250 ||
		new Set(matches.map((m) => m.key)).size !== matches.length ||
		matches.some((m) => !lineupValid(m))
	)
		throw new Error(
			'Select a complete event with no more than 250 qualification matches.',
		);
	const numbers = [
		...new Set(matches.flatMap((m) => [...m.red.teams, ...m.blue.teams])),
	];
	if (numbers.length > 100)
		throw new Error('This model supports up to 100 teams.');
	const timed = new Map(official.map((row) => [row.key, row]));
	const known = new Set(matches.map((match) => match.key));
	if (official.some((row) => row.status !== 'CANCELED' && !known.has(row.key)))
		throw new Error('Official schedule has missing qualification matches.');
	const scheduled = matches.filter((m) => !m.completed);
	for (const match of scheduled) {
		const row = timed.get(match.key);
		if (
			!row ||
			row.status !== 'SCHEDULED' ||
			row.scheduledAt == null ||
			row.observedAt >=
				Math.min(row.scheduledAt, row.predictedStartAt ?? Infinity) ||
			row.actualStartAt != null ||
			row.postResultAt != null ||
			row.redScore != null ||
			row.blueScore != null ||
			!same(row.red, match.red.teams) ||
			!same(row.blue, match.blue.teams)
		)
			throw new Error(
				'An unfinished match is in progress or mismatched. Refresh after its official result.',
			);
	}
	const validation = calibrate(matches, official);
	const metrics = {
		calibration: validation.calibration.length,
		holdout: validation.validated,
		brier: validation.brier,
		baselineBrier: validation.baselineBrier,
		scoreMae: validation.scoreMae,
		baselineScoreMae: validation.baselineScoreMae,
		bonusMae: validation.bonusMae,
	};
	const reason = !scheduled.length
		? 'Qualifying is complete. Historical match validation only; use official final standings.'
		: validation.brier >= validation.baselineBrier ||
			  validation.scoreMae >= validation.baselineScoreMae
			? 'Held-out forecasts did not beat both event baselines. Rank probabilities are withheld.'
			: null;
	if (reason)
		return {
			trials: 0,
			rows: [] as SeedDistribution[],
			validation: metrics,
			reason,
		};

	const model = fit(validation.rows);
	const possible = scheduled.map((match) => {
		const estimate = model.estimate(match);
		if (!estimate)
			throw new Error(
				'Every remaining scheduled robot requires at least two official match appearances.',
			);
		const override = overrides[match.key];
		const draws = samples(estimate, validation.calibration).filter(
			(draw) => !override || draw.outcome === override,
		);
		if (!draws.length)
			throw new Error(
				'An outcome override has no support in historical residuals. Use deterministic RankSim instead.',
			);
		return { match, draws };
	});
	const initial = new Map(numbers.map((team) => [team, { rp: 0, played: 0 }]));
	function apply(target: typeof initial, match: RankSimulationMatch, rp: Pair) {
		for (const [i, side] of (['red', 'blue'] as const).entries())
			for (const team of match[side].teams) {
				if (match.surrogateTeams?.includes(team)) continue;
				const total = target.get(team)!;
				total.played++;
				total.rp +=
					match.completed && match.disqualifiedTeams?.includes(team)
						? 0
						: rp[i];
			}
	}
	for (const match of matches.filter((m) => m.completed))
		apply(initial, match, recordedRP(match));
	const result = new Map<number, SeedDistribution>(
		numbers.map((team) => [
			team,
			{
				team,
				mean: [0, 0],
				topEight: [0, 0],
				firstSeed: [0, 0],
				atRank: team === focus ? numbers.map(() => [0, 0]) : [],
			},
		]),
	);
	const random = seeded(2026);
	for (let trial = 0; trial < trials; trial++) {
		const points = new Map(
			[...initial].map(([key, value]) => [key, { ...value }]),
		);
		for (const { match, draws } of possible) {
			const draw = draws[Math.floor(random() * draws.length)];
			apply(points, match, [
				draw.bonus[0] + winRp(draw.outcome, 'red'),
				draw.bonus[1] + winRp(draw.outcome, 'blue'),
			]);
		}
		const ranks = rankRanges(points);
		if (ranks.size !== numbers.length)
			throw new Error('One or more teams have no counted matches.');
		for (const [team, { best, worst }] of ranks) {
			const stat = result.get(team)!;
			stat.mean[0] += best / trials;
			stat.mean[1] += worst / trials;
			stat.topEight[0] += Number(worst <= 8);
			stat.topEight[1] += Number(best <= 8);
			stat.firstSeed[0] += Number(worst === 1);
			stat.firstSeed[1] += Number(best === 1);
			for (let r = best; r <= worst; r++)
				if (stat.atRank.length) {
					stat.atRank[r - 1][0] += Number(best === worst);
					stat.atRank[r - 1][1]++;
				}
		}
	}
	for (const row of result.values()) {
		for (const pair of [row.topEight, row.firstSeed, ...row.atRank]) {
			pair[0] /= trials;
			pair[1] /= trials;
		}
	}
	return {
		trials,
		rows: [...result.values()].sort((a, b) => a.mean[0] - b.mean[0]),
		validation: metrics,
		reason: null,
	};
}
