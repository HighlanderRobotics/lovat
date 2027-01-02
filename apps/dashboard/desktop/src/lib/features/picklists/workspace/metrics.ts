import type { RobotSeries } from '#lib/api/comparison-types.ts';
import { ROBOT_COVERAGE } from '#lib/api/comparison-types.ts';
import type {
	EventSchedule,
	TeamStanding,
	TeamSummary,
} from '#lib/data/model.ts';
import {
	buildRows,
	officialColumns,
	scoutingMetrics,
	type Cell,
	type ComparisonRow,
} from '#lib/features/strategy/comparison/model.ts';
import { csvCell } from '#lib/shared/workspace/storage.ts';
import { formColumnId, formColumnDescriptor } from './form-columns.ts';

export type MetricColumn = {
	id: string;
	label: string;
	kind: 'official' | 'scouting' | 'form';
	metric?: string;
};

type Statistic =
	| 'average'
	| 'recent'
	| 'median'
	| 'consistency'
	| 'max'
	| 'min'
	| 'samples'
	| 'coverage';
const statisticLabels: Record<Statistic, string> = {
	average: 'Average',
	recent: 'Recent average',
	median: 'Median',
	consistency: 'Standard deviation',
	max: 'Maximum',
	min: 'Minimum',
	samples: 'Observed matches',
	coverage: 'Coverage (%)',
};
const statistics: Statistic[] = [
	'average',
	'recent',
	'median',
	'consistency',
	'max',
	'min',
	'samples',
	'coverage',
];
const statisticPrefix: Record<Statistic, string> = {
	average: '',
	recent: 'Recent · ',
	median: 'Median · ',
	consistency: 'Std dev · ',
	max: 'Max · ',
	min: 'Min · ',
	samples: 'Observed · ',
	coverage: 'Coverage (%) · ',
};
export type MetricPickerGroup = {
	id: string;
	label: string;
	options: { id: string; label: string }[];
};
const withoutRatingScale = (label: string) =>
	label.replace(/\s*\(1[-–]5\)\s*$/, '');
const scoutingGroups: MetricPickerGroup[] = scoutingMetrics.map(
	({ id, label }) => ({
		id,
		label: withoutRatingScale(label),
		options:
			id === ROBOT_COVERAGE
				? [{ id: 'scout:' + id, label: 'Coverage (%)' }]
				: statistics.map((stat) => ({
						id: (stat === 'average' ? 'scout' : stat) + ':' + id,
						label: statisticLabels[stat],
					})),
	}),
);
const officialGroups: MetricPickerGroup[] = [
	{ id: 'rank', label: 'Event rank', options: [{ id: 'rank', label: 'Rank' }] },
	{
		id: 'rp',
		label: 'Ranking points',
		options: [{ id: 'rp', label: 'Total' }],
	},
	{
		id: 'played',
		label: 'Played',
		options: [{ id: 'played', label: 'Count' }],
	},
	{
		id: 'winRate',
		label: 'Win rate (%)',
		options: [{ id: 'winRate', label: 'Rate' }],
	},
];
const officialSeries = [
	{ id: 'allianceScore', label: 'Alliance score', observation: 'score' },
	{ id: 'opponentScore', label: 'Opponent score', observation: 'opponent' },
	{ id: 'margin', label: 'Score margin', observation: 'margin' },
	{ id: 'allianceAuto', label: 'Alliance auto score', observation: 'auto' },
] as const;
function officialStatisticId(id: string, stat: Statistic) {
	if (stat === 'average') return id;
	if (id === 'allianceScore' && stat === 'recent') return 'recentScore';
	if (id === 'allianceScore' && stat === 'consistency') return 'scoreSpread';
	return 'official:' + stat + ':' + id;
}
for (const group of officialSeries) {
	officialGroups.push({
		id: group.id,
		label: group.label,
		options: [
			...statistics.map((stat) => ({
				id: officialStatisticId(group.id, stat),
				label: statisticLabels[stat],
			})),
			...(group.id === 'allianceScore'
				? [{ id: 'scoreChange', label: 'Recent − overall' }]
				: []),
		],
	});
}
export function picklistMetricGroups(
	kind: 'official' | 'scouting',
): readonly MetricPickerGroup[] {
	return kind === 'official' ? officialGroups : scoutingGroups;
}
export const picklistMetricColumns: readonly MetricColumn[] = [
	...officialColumns.map((c) =>
		c.id === 'recentScore' ? { ...c, label: 'Recent alliance avg' } : c,
	),
	...officialSeries.flatMap((group) =>
		statistics
			.filter(
				(stat) =>
					!officialColumns.some(
						(c) => c.id === officialStatisticId(group.id, stat),
					),
			)
			.map((stat) => ({
				id: officialStatisticId(group.id, stat),
				label: statisticPrefix[stat] + group.label,
				kind: 'official' as const,
			})),
	),
	...scoutingMetrics.flatMap(({ id, label }) =>
		id === ROBOT_COVERAGE
			? [{ id: 'scout:' + id, label, kind: 'scouting' as const, metric: id }]
			: statistics.map((stat) => ({
					id: (stat === 'average' ? 'scout' : stat) + ':' + id,
					label: statisticPrefix[stat] + label,
					kind: 'scouting' as const,
					metric: id,
				})),
	),
];
export type MetricHeading = {
	name: string;
	question?: string;
	statistic?: string;
};
/** Header-only display names keep aggregation separate from the metric. */
export function picklistMetricHeading(
	columnId: string,
): MetricHeading | undefined {
	for (const group of [...scoutingGroups, ...officialGroups]) {
		const option = group.options.find((o) => o.id === columnId);
		if (!option) continue;
		if (group.options.length === 1) return undefined;
		const short: Record<string, string> = {
			Average: 'Avg',
			'Recent average': 'Recent',
			'Standard deviation': 'Std dev',
			Maximum: 'Max',
			Minimum: 'Min',
			'Observed matches': 'Observed',
			'Coverage (%)': 'Coverage (%)',
		};
		return {
			name: withoutRatingScale(group.label),
			statistic: short[option.label] ?? option.label,
		};
	}
	return undefined;
}
/** Maps all variants of an official match statistic to its originating observation. */
export function officialObservationKind(
	columnId: string,
): 'score' | 'opponent' | 'margin' | 'auto' | 'winRate' | undefined {
	const normalized = columnId.startsWith('official:')
		? columnId.split(':')[2]
		: columnId;
	if (normalized === 'winRate') return 'winRate';
	if (['recentScore', 'scoreChange', 'scoreSpread'].includes(normalized))
		return 'score';
	return officialSeries.find((group) => group.id === normalized)?.observation;
}
const knownColumns = new Set(picklistMetricColumns.map((c) => c.id));
export const defaultPicklistColumns = [
	'rank',
	'played',
	'rp',
	'scout:totalPoints',
	'scout:' + ROBOT_COVERAGE,
];
export const MAX_PICKLIST_COLUMNS = 14;

export function normalizePicklistColumns(ids: readonly string[]): string[] {
	return [
		...new Set(
			ids.filter((id) => knownColumns.has(id) || formColumnId.test(id)),
		),
	].slice(0, MAX_PICKLIST_COLUMNS);
}
function finite(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}
function summarize(values: readonly (number | null)[]): Cell {
	const valid = values.filter(finite);
	return {
		value: valid.length
			? valid.reduce((sum, value) => sum + value, 0) / valid.length
			: null,
		samples: valid.length,
		eligible: values.length,
	};
}
function spread(values: readonly (number | null)[]): Cell {
	const mean = summarize(values);
	return {
		...mean,
		value:
			mean.value !== null && mean.samples! >= 2
				? Math.sqrt(
						summarize(
							values.map((v) => (finite(v) ? (v - mean.value!) ** 2 : null)),
						).value!,
					)
				: null,
	};
}

function summarizeStatistic(
	values: readonly (number | null)[],
	stat: Statistic,
	window: number,
): Cell {
	const summary = summarize(values);
	if (stat === 'recent') return summarize(values.slice(-window));
	if (stat === 'consistency') return spread(values);
	if (stat === 'average') return summary;
	const sorted = values.filter(finite).sort((a, b) => a - b);
	let value: number | null = null;
	if (stat === 'samples') value = sorted.length;
	else if (stat === 'coverage')
		value = values.length ? (100 * sorted.length) / values.length : null;
	else if (sorted.length) {
		if (stat === 'min') value = sorted[0];
		else if (stat === 'max') value = sorted[sorted.length - 1];
		else if (stat === 'median')
			value =
				(sorted[Math.floor((sorted.length - 1) / 2)] +
					sorted[Math.floor(sorted.length / 2)]) /
				2;
	}
	return { ...summary, value };
}
export function buildPicklistMetricRows(
	roster: readonly TeamSummary[],
	standings: readonly TeamStanding[],
	eventId: string,
	schedule?: EventSchedule,
	series?: RobotSeries,
	recentWindow = 4,
): ComparisonRow[] {
	const window = Number.isInteger(recentWindow)
		? Math.min(5, Math.max(3, recentWindow))
		: 4;
	return buildRows(roster, standings, eventId, schedule, series).map((row) => {
		const cells = { ...row.cells };
		const observations = row.observations;
		if (schedule?.eventId === eventId) {
			cells.recentScore = summarize(
				observations.slice(-window).map((o) => o.score),
			);
			const recent = cells.recentScore;
			cells.scoreChange = {
				...recent,
				value:
					recent.value !== null &&
					recent.samples === recent.eligible &&
					cells.allianceScore.value !== null
						? recent.value - cells.allianceScore.value
						: null,
			};
		}

		for (const group of officialSeries) {
			const values = observations.map((o) =>
				group.observation === 'score'
					? o.score
					: group.observation === 'opponent'
						? o.opponent
						: group.observation === 'auto'
							? o.auto
							: o.score === null || o.opponent === null
								? null
								: o.score - o.opponent,
			);
			for (const stat of statistics) {
				const id = officialStatisticId(group.id, stat);
				if (id.startsWith('official:'))
					cells[id] =
						schedule?.eventId === eventId
							? summarizeStatistic(values, stat, window)
							: { value: null };
			}
		}
		for (const metric of scoutingMetrics) {
			if (metric.id === ROBOT_COVERAGE) continue;
			const id = metric.id;
			const loaded =
				series?.eventId === eventId &&
				schedule?.eventId === eventId &&
				series.metricIds.includes(id) &&
				Object.hasOwn(series.teams, String(row.team.number));
			const values = observations.map((o) => o.scout[id] ?? null);
			const summary = summarize(values);
			for (const stat of statistics) {
				if (stat === 'average') continue;
				cells[stat + ':' + id] = loaded
					? summarizeStatistic(values, stat, window)
					: { value: null };
			}
			cells['change:' + id] = loaded
				? {
						...cells['recent:' + id],
						value:
							cells['recent:' + id].value !== null &&
							cells['recent:' + id].samples ===
								cells['recent:' + id].eligible &&
							summary.value !== null
								? cells['recent:' + id].value! - summary.value
								: null,
					}
				: { value: null };
		}
		return { ...row, cells };
	});
}
export type MetricFilter = {
	search?: string;
	pinned?: readonly number[];
	tiers?: Readonly<Record<number, string>>;
	dnp?: readonly number[];
	dnpMode?: 'all' | 'exclude' | 'only';
	tier?: string;
	sort?: string;
	ascending?: boolean;
};
export function filterPicklistRows(
	rows: readonly ComparisonRow[],
	filter: MetricFilter = {},
) {
	const pins = new Set(filter.pinned ?? []),
		dnps = new Set(filter.dnp ?? []);
	const term = filter.search?.trim().toLowerCase() ?? '';
	return rows
		.filter(
			(row) =>
				(!term ||
					`${row.team.number} ${row.team.name}`.toLowerCase().includes(term)) &&
				(!filter.tier || filter.tiers?.[row.team.number] === filter.tier) &&
				(filter.dnpMode !== 'exclude' || !dnps.has(row.team.number)) &&
				(filter.dnpMode !== 'only' || dnps.has(row.team.number)),
		)
		.sort((a, b) => {
			const pin =
				Number(pins.has(b.team.number)) - Number(pins.has(a.team.number));
			if (pin) return pin;
			if (!filter.sort) return 0;
			const av =
				filter.sort === 'team' ? a.team.number : a.cells[filter.sort]?.value;
			const bv =
				filter.sort === 'team' ? b.team.number : b.cells[filter.sort]?.value;
			if (!finite(av)) return finite(bv) ? 1 : 0;
			if (!finite(bv)) return -1;
			return (
				(filter.ascending ? av - bv : bv - av) || a.team.number - b.team.number
			);
		});
}
export type MetricCriterion = {
	id: string;
	weight: number;
	direction?: 'higher' | 'lower';
};
/** Explicit bounded, cohort-normalized linear formula. All nonzero criteria required.
 * A constant metric contributes the same neutral 50 to each row; unknown is never zero.
 * Pass the full eligible cohort rather than the currently visible filtered rows.
 */
export function scorePicklistRows(
	rows: readonly ComparisonRow[],
	criteria: readonly MetricCriterion[],
): Record<number, number | null> {
	const result: Record<number, number | null> = Object.fromEntries(
		rows.map((r) => [r.team.number, null]),
	);
	if (
		criteria.length > MAX_PICKLIST_COLUMNS ||
		criteria.some(
			(c) =>
				(!knownColumns.has(c.id) && !formColumnId.test(c.id)) ||
				!finite(c.weight) ||
				c.weight < 0 ||
				c.weight > 100 ||
				(c.direction && !['higher', 'lower'].includes(c.direction)),
		) ||
		new Set(criteria.map((c) => c.id)).size !== criteria.length
	)
		return result;
	const active = criteria.filter((c) => c.weight > 0);
	if (!active.length) return result;
	const complete = rows.filter((r) =>
		active.every((c) => finite(r.cells[c.id]?.value)),
	);
	if (!complete.length) return result;
	const ranges = active.map((c) => {
		const values = complete.map((r) => r.cells[c.id].value!);
		return { min: Math.min(...values), max: Math.max(...values) };
	});
	const total = active.reduce((sum, c) => sum + c.weight, 0);
	for (const row of complete) {
		result[row.team.number] =
			(active.reduce((sum, c, i) => {
				const { min, max } = ranges[i],
					value = row.cells[c.id].value!;
				const normalized = max === min ? 0.5 : (value - min) / (max - min);
				return (
					sum +
					c.weight * (c.direction === 'lower' ? 1 - normalized : normalized)
				);
			}, 0) *
				100) /
			total;
	}
	return result;
}
export function picklistMetricCsv(
	rows: readonly ComparisonRow[],
	columnIds: readonly string[],
) {
	const columns = normalizePicklistColumns(columnIds).flatMap((id) => {
		const col =
			picklistMetricColumns.find((c) => c.id === id) ??
			formColumnDescriptor(id, {});
		return col ? [col] : [];
	});
	const header = [
		'Team',
		'Name',
		...columns.flatMap((c) => [
			c.label,
			c.label + ' known',
			c.label + ' eligible',
		]),
	];
	return [
		header.map(csvCell).join(','),
		...rows.map((r) =>
			[
				String(r.team.number),
				csvCell(r.team.name),
				...columns.flatMap((c) => {
					const cell = r.cells[c.id];
					return [cell?.value, cell?.samples, cell?.eligible].map((n) =>
						finite(n) ? String(n) : '',
					);
				}),
			].join(','),
		),
	].join('\r\n');
}
/** Strict bounded CSV/one-team-per-line import; first column only, safe numeric roster IDs. */
export function parsePicklistTeamCsv(
	text: string,
	allowedTeams: readonly number[],
): number[] {
	if (text.length > 1_000_000) throw new Error('CSV is too large');
	const allowed = new Set(allowedTeams),
		selected = new Set<number>();
	let field = '',
		first = '',
		col = 0,
		quoted = false,
		closed = false,
		line = 0;
	const endField = () => {
		if (!col) first = field;
		field = '';
		col++;
		closed = false;
	};
	const endRow = () => {
		endField();
		const raw = first.trim();
		if (raw && !(line === 0 && /^team(?: number)?$/i.test(raw))) {
			if (!/^\d+$/.test(raw) || !allowed.has(Number(raw)))
				throw new Error(
					'CSV contains a team outside this event: ' + raw.slice(0, 40),
				);
			selected.add(Number(raw));
		}
		first = '';
		col = 0;
		line++;
	};
	text = text.replace(/^\uFEFF/, '');
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (quoted) {
			if (ch === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i++;
				} else {
					quoted = false;
					closed = true;
				}
			} else field += ch;
		} else if (ch === ',') endField();
		else if (ch === '\n' || ch === '\r') {
			if (ch === '\r' && text[i + 1] === '\n') i++;
			endRow();
		} else if (closed) throw new Error('Unexpected text after quoted field');
		else if (ch === '"' && field === '') quoted = true;
		else if (ch === '"') throw new Error('Invalid CSV quote');
		else field += ch;
	}
	if (quoted) throw new Error('Unclosed quoted field');
	if (field || col || closed) endRow();
	return [...selected];
}
