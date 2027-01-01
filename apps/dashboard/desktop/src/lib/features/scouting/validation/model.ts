export type ReportIndexRow = {
	id: string;
	matchKey: string;
	team: number;
	scouterId: string;
	scouter: string;
	reliability?: string;
	flagged: boolean;
};
export type Observation = {
	id: string;
	team: number;
	scouter: string;
	sourceTeam?: number;
	note: string;
	issue: string;
	reliability?: string;
};
export type ValidationStation = {
	team: number;
	key: string;
	ownReports: number;
	externalReports: number | null;
};
export type ValidationMatch = {
	key: string;
	label: string;
	number: number;
	completed: boolean;
	red: ValidationStation[];
	blue: ValidationStation[];
	scores?: {
		red: OfficialScore;
		blue: OfficialScore;
	};
};
type OfficialScore = { score: number | null; fouls?: number };
export type MatchQuality = {
	match: ValidationMatch;
	missing: number;
	covered: number;
	extra: number;
	flagged: number;
	sameScoutDuplicates: number;
	indexed: ReportIndexRow[];
};
export type Estimate = { points: number; samples: number };
export type Comparison = {
	official: number | null;
	estimated: number | null;
	delta: number | null;
	robots: number;
	samples: number;
};
export const stations = (match: ValidationMatch) => [
	...match.red,
	...match.blue,
];

export function validationQueue(
	matches: readonly ValidationMatch[],
	reports: readonly ReportIndexRow[],
): MatchQuality[] {
	const byStation = new Map<string, ReportIndexRow[]>();
	const seen = new Set<string>();
	for (const report of reports) {
		if (seen.has(report.id)) continue;
		seen.add(report.id);
		const rows = byStation.get(report.matchKey) ?? [];
		rows.push(report);
		byStation.set(report.matchKey, rows);
	}
	return matches
		.filter((match) => match.completed)
		.map((match) => {
			const positions = stations(match);
			let duplicates = 0;
			const indexed: ReportIndexRow[] = [];
			for (const slot of positions) {
				const scouts = new Set<string>();
				for (const report of byStation.get(slot.key) ?? []) {
					if (report.team !== slot.team) continue;
					indexed.push(report);
					if (scouts.has(report.scouterId)) duplicates++;
					scouts.add(report.scouterId);
				}
			}
			const covered = positions.filter((slot) => slot.ownReports > 0).length;
			return {
				match,
				missing: positions.length - covered,
				covered,
				extra: positions.reduce(
					(sum, slot) => sum + Math.max(0, slot.ownReports - 1),
					0,
				),
				flagged: indexed.filter(
					(r) => r.flagged || r.reliability === 'BAD_REPORT',
				).length,
				sameScoutDuplicates: duplicates,
				indexed,
			};
		});
}

export function reliabilityLabel(reliability?: string, flagged = false) {
	if (reliability === 'BAD_REPORT') return 'Bad report';
	if (flagged || reliability?.startsWith('FLAGGED')) return 'Flagged';
	if (reliability === 'VERIFIED') return 'Verified';
	if (reliability === 'UNVERIFIED') return 'Unverified';
	return 'Not available';
}

export function compareAlliance(
	official: OfficialScore | undefined,
	slots: readonly ValidationStation[],
	estimates: ReadonlyMap<string, Estimate>,
): Comparison {
	const known = slots
		.map((slot) => estimates.get(slot.key))
		.filter(
			(row): row is Estimate =>
				row != null &&
				Number.isFinite(row.points) &&
				row.points >= 0 &&
				Number.isInteger(row.samples) &&
				row.samples > 0,
		);
	const score = official?.score,
		fouls = official?.fouls;
	const expected =
		typeof score === 'number' &&
		Number.isFinite(score) &&
		score >= 0 &&
		typeof fouls === 'number' &&
		Number.isFinite(fouls) &&
		fouls >= 0 &&
		fouls <= score
			? score - fouls
			: null;
	const total =
		slots.length === 3 && known.length === 3
			? known.reduce((sum, row) => sum + row.points, 0)
			: null;
	return {
		official: expected,
		estimated: total,
		delta: expected !== null && total !== null ? total - expected : null,
		robots: known.length,
		samples: known.reduce((sum, row) => sum + row.samples, 0),
	};
}

export function filterObservations(
	observations: readonly Observation[],
	search: string,
	issuesOnly: boolean,
) {
	const query = search.trim().toLowerCase();
	return observations.filter(
		(row) =>
			(!issuesOnly || !!row.issue.trim()) &&
			(!query ||
				[
					row.team,
					row.scouter,
					row.sourceTeam,
					row.note,
					row.issue,
					reliabilityLabel(row.reliability),
				].some(
					(value) =>
						value != null && String(value).toLowerCase().includes(query),
				)),
	);
}
