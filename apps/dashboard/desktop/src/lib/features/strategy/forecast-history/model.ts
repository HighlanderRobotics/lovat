/** This feature uses exclusively official match participants, scores and times.
 * Private scouting-source selection is intentionally not read or persisted. */
export type OfficialMatch = {
	key: string;
	label: string;
	status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELED';
	observedAt: number;
	scheduledAt: number | null;
	predictedStartAt: number | null;
	actualStartAt: number | null;
	postResultAt: number | null;
	red: [number, number, number];
	blue: [number, number, number];
	redScore: number | null;
	blueScore: number | null;
};
export const method = 'official-qualification-opr-v1' as const;
export type ForecastSnapshot = {
	event: string;
	matchKey: string;
	red: OfficialMatch['red'];
	blue: OfficialMatch['blue'];
	capturedAt: number;
	method: typeof method;
	redEstimate: number;
	blueEstimate: number;
	trainingMatches: number;
	minimumAppearances: number;
};
export const maxSnapshots = 1000;
const timestamp = (value: unknown): number | null => {
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value))
		return null;
	const parsed = Date.parse(value);
	return Number.isFinite(parsed) ? parsed : null;
};
const validTime = (value: unknown): value is number =>
	typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const score = (value: unknown): number | null =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0
		? value
		: null;
const record = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
const lineup = (value: unknown): [number, number, number] | null => {
	if (
		!Array.isArray(value) ||
		value.length !== 3 ||
		value.some(
			(team) => !Number.isSafeInteger(team) || team < 1 || team > 2147483647,
		)
	)
		return null;
	if (new Set(value).size !== 3) return null;
	return [...value].sort((a, b) => a - b) as [number, number, number];
};
const sameLineup = (a: readonly number[], b: readonly number[]) =>
	[...a].sort((x, y) => x - y).join(',') ===
	[...b].sort((x, y) => x - y).join(',');

/** Parse only complete official qualification rows. Never rely on the legacy
 * first-unfinished-match approximation or any private scouting fields. */
export function parseOfficialSchedule(input: unknown): OfficialMatch[] {
	if (!Array.isArray(input) || input.length > maxSnapshots)
		throw new Error('Official schedule unavailable or incomplete.');
	const result: OfficialMatch[] = [];
	for (const raw of input) {
		const row = record(raw),
			official = record(row.official);
		if (official.level !== 'QUALIFICATION') continue;
		const observedAt = timestamp(official.observedAt);
		const red = lineup(
			[1, 2, 3].map((index) => record(row['team' + index]).number),
		);
		const blue = lineup(
			[4, 5, 6].map((index) => record(row['team' + index]).number),
		);
		const status = official.status;
		if (
			typeof official.key !== 'string' ||
			!official.key ||
			!observedAt ||
			!red ||
			!blue ||
			new Set([...red, ...blue]).size !== 6 ||
			(status !== 'SCHEDULED' &&
				status !== 'IN_PROGRESS' &&
				status !== 'COMPLETED' &&
				status !== 'CANCELED') ||
			typeof row.matchNumber !== 'number' ||
			!Number.isSafeInteger(row.matchNumber) ||
			row.matchNumber < 1
		)
			continue;
		const scores = record(row.scores);
		if (
			['scheduledAt', 'predictedStartAt', 'actualStartAt', 'postResultAt'].some(
				(field) =>
					official[field] !== null && timestamp(official[field]) === null,
			) ||
			['red', 'blue'].some(
				(color) =>
					record(scores[color]).score !== null &&
					score(record(scores[color]).score) === null,
			)
		)
			continue;
		result.push({
			key: official.key,
			label: 'Q' + row.matchNumber,
			status,
			observedAt,
			scheduledAt: timestamp(official.scheduledAt),
			predictedStartAt: timestamp(official.predictedStartAt),
			actualStartAt: timestamp(official.actualStartAt),
			postResultAt: timestamp(official.postResultAt),
			red,
			blue,
			redScore: score(record(scores.red).score),
			blueScore: score(record(scores.blue).score),
		});
	}
	if (
		!result.length ||
		new Set(result.map((row) => row.key)).size !== result.length ||
		new Set(result.map((row) => row.observedAt)).size !== 1
	)
		throw new Error('Official match timing is unavailable on this API.');
	return result;
}

/** A conservative condition: known future scheduled time, no actual start,
 * result, or score; predicted start may make the cutoff earlier, never later.
 * A delayed or early actual start will be checked again when results arrive. */
export function canCapture(match: OfficialMatch): boolean {
	const cutoff =
		match.scheduledAt == null
			? null
			: Math.min(match.scheduledAt, match.predictedStartAt ?? Infinity);
	return (
		match.status === 'SCHEDULED' &&
		cutoff != null &&
		match.observedAt < cutoff &&
		match.actualStartAt == null &&
		match.postResultAt == null &&
		match.redScore == null &&
		match.blueScore == null
	);
}

/** Ridge-regularized least squares over official prior alliance scores. The
 * tiny diagonal term stabilizes underdetermined schedules; this is a baseline,
 * not a calibrated or causal robot rating. */
function fit(
	alliances: readonly { teams: readonly number[]; score: number }[],
) {
	const teams = [...new Set(alliances.flatMap((alliance) => alliance.teams))];
	if (teams.length > 150)
		throw new Error('Official forecast baseline supports up to 150 teams.');
	const index = new Map(teams.map((team, i) => [team, i]));
	const columns = teams.length;
	const matrix = teams.map(() => new Float64Array(columns + 1));
	const appearances = new Map<number, number>();
	for (const alliance of alliances) {
		const slots = alliance.teams.map((team) => index.get(team)!);
		for (const i of slots) {
			for (const j of slots) matrix[i][j]++;
			matrix[i][columns] += alliance.score;
		}
		for (const team of alliance.teams)
			appearances.set(team, (appearances.get(team) ?? 0) + 1);
	}
	for (let i = 0; i < columns; i++) matrix[i][i] += 1e-6;
	for (let i = 0; i < columns; i++)
		for (let row = i + 1; row < columns; row++) {
			const factor = matrix[row][i] / matrix[i][i];
			for (let col = i; col <= columns; col++)
				matrix[row][col] -= factor * matrix[i][col];
		}
	const ratings = new Float64Array(columns);
	for (let i = columns - 1; i >= 0; i--) {
		let value = matrix[i][columns];
		for (let j = i + 1; j < columns; j++) value -= matrix[i][j] * ratings[j];
		ratings[i] = value / matrix[i][i];
	}
	return {
		ratings: new Map(teams.map((team, i) => [team, ratings[i]])),
		appearances,
	};
}

export function captureForecast(
	event: string,
	matches: readonly OfficialMatch[],
	key: string,
): ForecastSnapshot {
	const target = matches.find((match) => match.key === key);
	if (!target || !canCapture(target))
		throw new Error(
			'This match is no longer confirmed scheduled before its known start time.',
		);
	const historical = matches.filter(
		(match) =>
			match.key !== target.key &&
			match.status === 'COMPLETED' &&
			match.actualStartAt != null &&
			match.postResultAt != null &&
			match.actualStartAt <= match.postResultAt &&
			match.postResultAt < target.observedAt &&
			match.redScore != null &&
			match.blueScore != null,
	);
	const { ratings, appearances } = fit(
		historical.flatMap((match) => [
			{ teams: match.red, score: match.redScore! },
			{ teams: match.blue, score: match.blueScore! },
		]),
	);
	const minimumAppearances = Math.min(
		...[...target.red, ...target.blue].map(
			(team) => appearances.get(team) ?? 0,
		),
	);
	if (minimumAppearances < 2)
		throw new Error(
			'Each participating team needs at least two completed official qualification results.',
		);
	const estimate = (teams: readonly number[]) => {
		const sum = teams.reduce(
			(total, team) => total + (ratings.get(team) ?? Number.NaN),
			0,
		);
		const value = score(Math.max(0, sum));
		if (value == null)
			throw new Error('Could not calculate an official baseline.');
		return Math.round(value * 10) / 10;
	};
	return {
		event,
		matchKey: key,
		red: [...target.red],
		blue: [...target.blue],
		capturedAt: target.observedAt,
		method,
		redEstimate: estimate(target.red),
		blueEstimate: estimate(target.blue),
		trainingMatches: historical.length,
		minimumAppearances,
	};
}

export function parseSnapshots(
	input: unknown,
	event: string,
): ForecastSnapshot[] {
	if (!Array.isArray(input)) return [];
	const valid: ForecastSnapshot[] = [];
	const keys = new Set<string>();
	for (const raw of input.slice(0, maxSnapshots)) {
		const row = record(raw),
			red = lineup(row.red),
			blue = lineup(row.blue);
		const redEstimate = score(row.redEstimate),
			blueEstimate = score(row.blueEstimate);
		if (
			row.event !== event ||
			row.method !== method ||
			typeof row.matchKey !== 'string' ||
			!row.matchKey ||
			keys.has(row.matchKey) ||
			!red ||
			!blue ||
			new Set([...red, ...blue]).size !== 6 ||
			!validTime(row.capturedAt) ||
			redEstimate == null ||
			blueEstimate == null ||
			typeof row.trainingMatches !== 'number' ||
			!Number.isSafeInteger(row.trainingMatches) ||
			row.trainingMatches < 1 ||
			typeof row.minimumAppearances !== 'number' ||
			!Number.isSafeInteger(row.minimumAppearances) ||
			row.minimumAppearances < 2
		)
			continue;
		keys.add(row.matchKey);
		valid.push({
			event,
			matchKey: row.matchKey,
			red,
			blue,
			capturedAt: row.capturedAt,
			method,
			redEstimate,
			blueEstimate,
			trainingMatches: row.trainingMatches,
			minimumAppearances: row.minimumAppearances,
		});
	}
	return valid;
}

export type Evaluation =
	| {
			status:
				| 'pending'
				| 'lineup changed'
				| 'timing unverified'
				| 'not pre-match'
				| 'cancelled'
				| 'result unavailable';
	  }
	| {
			status: 'scored';
			actualRed: number;
			actualBlue: number;
			redError: number;
			blueError: number;
			marginError: number;
	  };

export function evaluate(
	snapshot: ForecastSnapshot,
	match: OfficialMatch | undefined,
): Evaluation {
	if (!match) return { status: 'result unavailable' };
	if (
		!sameLineup(snapshot.red, match.red) ||
		!sameLineup(snapshot.blue, match.blue)
	)
		return { status: 'lineup changed' };
	if (match.status === 'CANCELED') return { status: 'cancelled' };
	if (match.status !== 'COMPLETED') return { status: 'pending' };
	if (
		match.actualStartAt == null ||
		match.postResultAt == null ||
		match.actualStartAt > match.postResultAt ||
		match.postResultAt > match.observedAt
	)
		return { status: 'timing unverified' };
	if (snapshot.capturedAt >= match.actualStartAt)
		return { status: 'not pre-match' };
	if (match.redScore == null || match.blueScore == null)
		return { status: 'result unavailable' };
	return {
		status: 'scored',
		actualRed: match.redScore,
		actualBlue: match.blueScore,
		redError: snapshot.redEstimate - match.redScore,
		blueError: snapshot.blueEstimate - match.blueScore,
		marginError:
			snapshot.redEstimate -
			snapshot.blueEstimate -
			(match.redScore - match.blueScore),
	};
}
export function summarize(evaluations: readonly Evaluation[]) {
	const scored = evaluations.filter(
		(row): row is Extract<Evaluation, { status: 'scored' }> =>
			row.status === 'scored',
	);
	if (!scored.length)
		return { count: 0, mae: null, marginMae: null, bias: null };
	return {
		count: scored.length,
		mae:
			scored.reduce(
				(sum, row) => sum + Math.abs(row.redError) + Math.abs(row.blueError),
				0,
			) /
			(2 * scored.length),
		marginMae:
			scored.reduce((sum, row) => sum + Math.abs(row.marginError), 0) /
			scored.length,
		bias:
			scored.reduce((sum, row) => sum + row.redError + row.blueError, 0) /
			(2 * scored.length),
	};
}

/** Identity comes from a freshly verified profile, not a mutable local name or
 * deprecated team mapping. Partition API tenants too; never mix snapshots. */
export function forecastPartition(
	apiBase: string,
	accountId: string,
	team: number,
	event: string,
) {
	return JSON.stringify([apiBase, accountId, team, event]);
}
