import type { CustomRatingMetric, RatingSummary } from '@lovat/forms';
import type {
	Cell,
	ComparisonRow,
} from '#lib/features/strategy/comparison/model.ts';
import type {
	MetricColumn,
	MetricPickerGroup,
	MetricHeading,
} from './metrics.ts';
export const formColumnId =
	/^form:(avg|recent|median|std|maximum|minimum|observations|matches):[a-f0-9]{64}$/;
type FormStatistic =
	| 'avg'
	| 'recent'
	| 'median'
	| 'std'
	| 'maximum'
	| 'minimum'
	| 'observations'
	| 'matches';
const labels: Record<FormStatistic, { label: string; short: string }> = {
	avg: { label: 'Average', short: 'Avg' },
	recent: { label: 'Recent average', short: 'Recent' },
	median: { label: 'Median', short: 'Median' },
	std: { label: 'Standard deviation', short: 'Std dev' },
	maximum: { label: 'Maximum', short: 'Max' },
	minimum: { label: 'Minimum', short: 'Min' },
	observations: { label: 'Observed ratings', short: 'Observed' },
	matches: { label: 'Observed matches', short: 'Matches' },
};
type FormColumn = {
	descriptor: MetricColumn;
	statistic: FormStatistic;
	rating: CustomRatingMetric;
	heading: MetricHeading & { statistic: string };
};
export type FormPickerGroup = {
	id: string;
	label: string;
	questions: MetricPickerGroup[];
};
export type FormColumns = {
	forms: FormPickerGroup[];
	columns: Record<string, FormColumn>;
};
export async function formColumnsFor(
	ratings: readonly CustomRatingMetric[],
): Promise<FormColumns> {
	const forms = new Map<string, FormPickerGroup>();
	const columns: Record<string, FormColumn> = {};
	for (const rating of ratings) {
		const digest = Array.from(
			new Uint8Array(
				await crypto.subtle.digest(
					'SHA-256',
					new TextEncoder().encode(rating.id),
				),
			),
			(v) => v.toString(16).padStart(2, '0'),
		).join('');
		const name = rating.formName;
		const question = rating.questionTitle;
		// Only disambiguate in the picker when multiple historical definitions
		// would otherwise have identical question names. Keep headers clean.
		const duplicateTitle = ratings.some(
			(other) =>
				other.id !== rating.id &&
				other.formId === rating.formId &&
				other.questionTitle === question,
		);
		const questionLabel = duplicateTitle
			? question +
				' (revision ' +
				rating.version +
				', ' +
				rating.minimum +
				'–' +
				rating.maximum +
				')'
			: question;
		let form = forms.get(rating.formId);
		if (!form) {
			form = { id: rating.formId, label: name, questions: [] };
			forms.set(rating.formId, form);
		}
		const stats: FormStatistic[] = [
			'avg',
			'recent',
			'median',
			'std',
			'maximum',
			'minimum',
			'observations',
			...(rating.target === 'match' ? ['matches' as const] : []),
		];
		const options = stats.map((statistic) => {
			const id = 'form:' + statistic + ':' + digest;
			const heading = { name, question, statistic: labels[statistic].short };
			columns[id] = {
				descriptor: {
					id,
					label: [name, questionLabel, heading.statistic].join(' · '),
					kind: 'form',
				},
				statistic,
				rating,
				heading,
			};
			return { id, label: labels[statistic].label };
		});
		form.questions.push({ id: digest, label: questionLabel, options });
	}
	return { forms: [...forms.values()], columns };
}
export function formColumnHeading(id: string, columns: FormColumns['columns']) {
	const known = columns[id];
	if (known) return known.heading;
	const match = formColumnId.exec(id);
	return match
		? {
				name: 'Unavailable form rating',
				statistic: labels[match[1] as FormStatistic].short,
			}
		: undefined;
}
export function formColumnDescriptor(
	id: string,
	columns: FormColumns['columns'],
): MetricColumn | undefined {
	const known = columns[id]?.descriptor;
	if (known) return known;
	const heading = formColumnHeading(id, columns);
	return heading
		? { id, label: heading.name + ' · ' + heading.statistic, kind: 'form' }
		: undefined;
}
function chronologicalSamples(
	summary: RatingSummary,
	rating: CustomRatingMetric,
) {
	const samples = (summary.samples ?? []).filter((sample) =>
		Number.isFinite(sample.value),
	);
	if (rating.target === 'match') {
		const order = (key: string) => {
			const match = key.match(/_(qm|em)(\d+)$/);
			return match
				? (match[1] === 'em' ? 1000000 : 0) + Number(match[2])
				: Number.MAX_SAFE_INTEGER;
		};
		return [...samples].sort((a, b) => order(a.key) - order(b.key));
	}
	return [...samples].sort(
		(a, b) =>
			(Date.parse(a.receivedAt ?? '') || 0) -
			(Date.parse(b.receivedAt ?? '') || 0),
	);
}
export function formMetricSamples(
	column: FormColumn | undefined,
	team: number,
) {
	if (!column) return undefined;
	const summary = column.rating.teams.get(team);
	if (!summary?.samples) return undefined;
	return chronologicalSamples(summary, column.rating).map((sample, index) => ({
		match:
			column.rating.target === 'match'
				? sample.key.split('_').at(-1)!.toUpperCase()
				: 'Response ' + (index + 1),
		value: sample.value,
		recentEligible:
			column.rating.target === 'match' ||
			Number.isFinite(Date.parse(sample.receivedAt ?? '')),
	}));
}
function formCell(column: FormColumn, team: number, window: number): Cell {
	const summary = column.rating.teams.get(team);
	if (!summary) return { value: null };
	const samples = chronologicalSamples(summary, column.rating),
		values = samples.map((s) => s.value),
		sorted = [...values].sort((a, b) => a - b);
	let value: number | null = null;
	switch (column.statistic) {
		case 'avg':
			value = summary.mean;
			break;
		case 'observations':
			value = summary.observations;
			break;
		case 'matches':
			value = summary.matches;
			break;
		case 'recent': {
			const eligible =
				column.rating.target === 'team'
					? samples.filter((s) =>
							Number.isFinite(Date.parse(s.receivedAt ?? '')),
						)
					: samples;
			const recent = eligible.slice(-window);
			value = recent.length
				? recent.reduce((a, b) => a + b.value, 0) / recent.length
				: null;
			break;
		}
		case 'median':
			value = sorted.length
				? (sorted[Math.floor((sorted.length - 1) / 2)] +
						sorted[Math.floor(sorted.length / 2)]) /
					2
				: null;
			break;
		case 'std':
			value =
				values.length >= 2
					? Math.sqrt(
							values.reduce((a, b) => a + (b - summary.mean) ** 2, 0) /
								values.length,
						)
					: null;
			break;
		case 'maximum':
			value = sorted.at(-1) ?? null;
			break;
		case 'minimum':
			value = sorted[0] ?? null;
			break;
	}
	return {
		value,
		samples:
			column.rating.target === 'match' ? summary.matches : summary.observations,
	};
}
export function withFormMetricCells(
	rows: ComparisonRow[],
	ids: readonly string[],
	columns: FormColumns['columns'],
	recent: number,
) {
	const formIds = ids.filter((id) => formColumnId.test(id));
	if (!formIds.length) return rows;
	return rows.map((row) => ({
		...row,
		cells: {
			...row.cells,
			...Object.fromEntries(
				formIds.map((id) => [
					id,
					columns[id]
						? formCell(columns[id], row.team.number, recent)
						: { value: null },
				]),
			),
		},
	}));
}
