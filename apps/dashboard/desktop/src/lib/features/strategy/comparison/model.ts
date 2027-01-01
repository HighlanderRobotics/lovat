import type { MetricRanking } from '#lib/api/endpoints.ts';
import type {
	EventSchedule,
	TeamStanding,
	TeamSummary,
} from '#lib/data/model.ts';
import { metricCategories } from '#lib/metrics.ts';

export const officialColumns = [
	{ id: 'rank', label: 'Rank', kind: 'official' },
	{ id: 'rp', label: 'RP', kind: 'official' },
	{ id: 'played', label: 'Played', kind: 'official' },
	{ id: 'allianceScore', label: 'Avg alliance score', kind: 'official' },
	{ id: 'recentScore', label: 'Last 4 alliance avg', kind: 'official' },
	{ id: 'scoreChange', label: 'Recent − overall', kind: 'official' },
	{ id: 'scoreSpread', label: 'Score std dev', kind: 'official' },
	{ id: 'opponentScore', label: 'Avg opponent score', kind: 'official' },
	{ id: 'margin', label: 'Avg margin', kind: 'official' },
	{ id: 'winRate', label: 'Win rate (%)', kind: 'official' },
	{ id: 'allianceAuto', label: 'Avg alliance auto', kind: 'official' },
] as const;
export type OfficialMetric = (typeof officialColumns)[number]['id'];
export const scoutingColumns = metricCategories.flatMap(({ metrics }) =>
	metrics.map((m) => ({
		id: 'scout:' + m.path,
		kind: 'scouting' as const,
		label: 'Scout ' + m.abbreviatedLocalizedName,
	})),
);
export const columns = [...officialColumns, ...scoutingColumns];
export const defaultColumns: string[] = [
	'rank',
	'rp',
	'allianceScore',
	'recentScore',
	'scoreChange',
	'winRate',
];
export const MAX_COMPARE = 5;
export const MAX_VISIBLE_COLUMNS = 12;

export interface Observation {
	match: string;
	number: number;
	score: number | null;
	opponent: number | null;
	auto: number | null;
}
export interface Cell {
	value: number | null;
	/** Count of known observations and eligible matches, when available. */
	samples?: number;
	eligible?: number;
}
export interface ComparisonRow {
	team: TeamSummary;
	observations: Observation[];
	cells: Record<string, Cell>;
}

function score(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0
		? value
		: null;
}
function mean(values: (number | null)[]): Cell {
	const known = values.filter((v): v is number => v !== null);
	return {
		value: known.length
			? known.reduce((sum, n) => sum + n, 0) / known.length
			: null,
		samples: known.length,
		eligible: values.length,
	};
}

/** Only completed qualifications for the exact selected event. Unknown score is not a loss or zero. */
export function buildRows(
	roster: readonly TeamSummary[],
	standings: readonly TeamStanding[],
	eventId: string,
	schedule?: EventSchedule,
	scouted: Readonly<Record<string, MetricRanking[]>> = {},
): ComparisonRow[] {
	const official = new Map(
		standings
			.filter((r) => r.eventId === eventId)
			.map((r) => [r.team.number, r]),
	);
	const observations = new Map<number, Observation[]>();
	const seen = new Set<string>();
	for (const match of [
		...(schedule?.eventId === eventId ? schedule.matches : []),
	].sort((a, b) => a.number - b.number)) {
		if (
			match.phase !== 'completed' ||
			match.level !== 'qualification' ||
			seen.has(match.key)
		)
			continue;
		seen.add(match.key);
		for (const side of ['red', 'blue'] as const) {
			const other = side === 'red' ? 'blue' : 'red';
			for (const team of new Set(match[side])) {
				if (match[other].includes(team)) continue;
				const list = observations.get(team) ?? [];
				list.push({
					match: match.label,
					number: match.number,
					score: score(match.scores?.[side].score),
					opponent: score(match.scores?.[other].score),
					auto: score(match.scores?.[side].auto),
				});
				observations.set(team, list);
			}
		}
	}

	const scoutValues = new Map<string, Map<number, number>>();
	for (const [metric, rows] of Object.entries(scouted)) {
		scoutValues.set(
			'scout:' + metric,
			new Map(
				rows
					.filter((r) => r.value !== null && Number.isFinite(r.value))
					.map((r) => [r.team, r.value]),
			),
		);
	}
	return [...new Map(roster.map((team) => [team.number, team])).values()].map(
		(team) => {
			const rows = observations.get(team.number) ?? [];
			const standing = official.get(team.number);
			const overall = mean(rows.map((r) => r.score));
			const recent = mean(rows.slice(-4).map((r) => r.score));
			const deviation =
				overall.value !== null && overall.samples! >= 2
					? Math.sqrt(
							mean(
								rows.map(({ score }) =>
									score === null ? null : (score - overall.value!) ** 2,
								),
							).value!,
						)
					: null;
			const cells: Record<string, Cell> = {
				rank: { value: standing?.rank ?? null },
				rp: { value: standing?.rankingPoints ?? null },
				played: {
					value:
						standing?.played ??
						(schedule?.eventId === eventId ? rows.length : null),
				},
				allianceScore: overall,
				recentScore: recent,
				// A trend comparison needs a fully known recent window; otherwise the
				// last-4 average may exist, but the difference is intentionally hidden.
				scoreChange: {
					value:
						recent.samples === recent.eligible &&
						recent.value !== null &&
						overall.value !== null
							? recent.value - overall.value
							: null,
					samples: recent.samples,
					eligible: recent.eligible,
				},
				scoreSpread: {
					value: deviation,
					samples: overall.samples,
					eligible: overall.eligible,
				},
				opponentScore: mean(rows.map((r) => r.opponent)),
				margin: mean(
					rows.map((r) =>
						r.score === null || r.opponent === null
							? null
							: r.score - r.opponent,
					),
				),
				winRate: mean(
					rows.map((r) =>
						r.score === null || r.opponent === null
							? null
							: r.score > r.opponent
								? 100
								: r.score === r.opponent
									? 50
									: 0,
					),
				),
				allianceAuto: mean(rows.map((r) => r.auto)),
			};
			for (const c of scoutingColumns) {
				cells[c.id] = {
					value: scoutValues.get(c.id)?.get(team.number) ?? null,
				};
			}
			return { team, observations: rows, cells };
		},
	);
}

export function orderRows(
	rows: readonly ComparisonRow[],
	sort: string,
	ascending: boolean,
	selected: readonly number[],
	pinned: boolean,
	search: string,
) {
	const term = search.trim().toLocaleLowerCase();
	return rows
		.filter(
			({ team }) =>
				!term ||
				`${team.number} ${team.name}`.toLocaleLowerCase().includes(term),
		)
		.slice()
		.sort((a, b) => {
			if (pinned) {
				const pin =
					Number(selected.includes(b.team.number)) -
					Number(selected.includes(a.team.number));
				if (pin) return pin;
			}
			const av = sort === 'team' ? a.team.number : a.cells[sort]?.value;
			const bv = sort === 'team' ? b.team.number : b.cells[sort]?.value;
			if (av == null && bv != null) return 1;
			if (bv == null && av != null) return -1;
			return (
				(av != null && bv != null ? (ascending ? av - bv : bv - av) : 0) ||
				a.team.number - b.team.number
			);
		});
}
export function toggleTeam(
	selected: readonly number[],
	number: number,
): number[] {
	if (selected.includes(number))
		return selected.filter((team) => team !== number);
	if (selected.length >= MAX_COMPARE) return [...selected];
	return [...selected, number];
}

export function scatterPoints(
	rows: readonly ComparisonRow[],
	x: string,
	y: string,
	selected: readonly number[],
) {
	return rows.flatMap((row) => {
		const xv = row.cells[x]?.value,
			yv = row.cells[y]?.value;
		return xv == null || yv == null
			? []
			: [
					{
						label: `${row.team.number} ${row.team.name}`,
						x: xv,
						y: yv,
						highlighted: selected.includes(row.team.number),
					},
				];
	});
}

export function trendSeries(
	rows: readonly ComparisonRow[],
	selected: readonly number[],
	metric: 'score' | 'opponent' | 'auto',
) {
	// Align the teams by their own qualification appearance (rather than event
	// schedule ordinal); missing observations remain explicit holes.
	const teams = selected.flatMap(
		(n) => rows.find((r) => r.team.number === n) ?? [],
	);
	const length = Math.max(0, ...teams.map((row) => row.observations.length));
	return {
		labels: Array.from({ length }, (_, i) => String(i + 1)),
		series: teams.map(({ team, observations }) => ({
			label: String(team.number),
			values: Array.from(
				{ length },
				(_, i) => observations[i]?.[metric] ?? null,
			),
		})),
	};
}

export function formatCell(id: string, value: number | null | undefined) {
	if (value == null || !Number.isFinite(value)) return '—';
	return ['rank', 'rp', 'played', 'team'].includes(id)
		? String(value)
		: value.toFixed(1);
}

/** Preserve numeric fields and prevent spreadsheet formula injection in team names. */
function csvText(value: string): string {
	const guarded = /^[\s]*[=+\-@\t\r\n]/u.test(value) ? "'" + value : value;
	return '"' + guarded.replaceAll('"', '""') + '"';
}
export function csv(
	rows: readonly ComparisonRow[],
	selectedColumns: readonly string[],
) {
	const descriptors = columns.filter((c) => selectedColumns.includes(c.id));
	const head = [
		'Team',
		'Name',
		...descriptors.flatMap((c) =>
			c.kind === 'official' && !['rank', 'rp', 'played'].includes(c.id)
				? [c.label, c.label + ' valid samples', c.label + ' eligible matches']
				: [c.label],
		),
	];
	return [
		head.map(csvText).join(','),
		...rows.map(({ team, cells }) =>
			[
				String(team.number),
				csvText(team.name),
				...descriptors.flatMap((c) => {
					const cell = cells[c.id];
					const value = cell?.value ?? '';
					return c.kind === 'official' &&
						!['rank', 'rp', 'played'].includes(c.id)
						? [value, cell?.samples ?? '', cell?.eligible ?? '']
						: [value];
				}),
			].join(','),
		),
	].join('\r\n');
}
