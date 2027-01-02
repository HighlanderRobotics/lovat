export type Answer = string | number | boolean | readonly string[];
export interface Metric {
	id: string;
	label: string;
	units?: string;
	direction: 'higher' | 'lower';
	showRank?: boolean;
	aggregation?: 'sum' | 'mean';
}
export interface Option {
	id: string;
	label: string;
}
export interface Breakdown {
	id: string;
	label: string;
	options: readonly Option[];
}
export interface Question {
	id: string;
	label: string;
	kind: 'text' | 'rating' | 'single' | 'multiple' | 'photo' | 'boolean';
	options?: readonly Option[];
	max?: number;
}
export interface Form {
	id: string;
	label: string;
	questions: readonly Question[];
}
export interface Season {
	id: string;
	label: string;
	categories: readonly {
		id: string;
		label: string;
		metrics: readonly Metric[];
	}[];
	breakdowns: readonly Breakdown[];
	forms: readonly Form[];
}
export interface Team {
	number: number;
	name: string;
	logo?: string;
	builds?: Readonly<Record<string, string>>;
}
export interface Report {
	id: string;
	team: number;
	season: string;
	source: string;
	match?: string;
	scouter?: string;
	officialMatch?: {
		url: string;
		color: string;
		teams: readonly number[];
		opponents: readonly number[];
	};
	event?: string;
	note?: string;
	canEditNote?: boolean;
	metrics?: Readonly<Record<string, number | null | undefined>>;
	breakdowns?: Readonly<Record<string, string | null>>;
	forms?: Readonly<Record<string, Readonly<Record<string, Answer | null>>>>;
	capturedFormQuestions?: Readonly<Record<string, readonly Question[]>>;
}
export interface Source {
	id: string;
	label: string;
	season: string;
	reportSources: readonly string[];
	displayName?: string;
	eventUrl?: string;
	build: string;
	teamStandings?: Readonly<Record<number, { rank: number; record: string }>>;
	/** Only present in the labelled demo fixtures; not an official match statistic. */
	demoOverview?: Readonly<
		Record<number, { rawLovatScore: number; opr: number; noShows: number }>
	>;
}
export interface RobotPhoto {
	team: number;
	season: string;
	build: string;
	url: string;
}
export interface LookupData {
	teams: readonly Team[];
	seasons: readonly Season[];
	sources: readonly Source[];
	reports: readonly Report[];
	photos: readonly RobotPhoto[];
}
export function scopedReports(data: LookupData, source: Source) {
	return data.reports.filter(
		(report) =>
			report.season === source.season &&
			source.reportSources.includes(report.source),
	);
}
export function metricResult(metric: Metric, reports: readonly Report[]) {
	const values = reports.flatMap((report) => {
		const value = report.metrics?.[metric.id];
		return typeof value === 'number' && Number.isFinite(value) ? [value] : [];
	});
	if (!values.length) return undefined;
	const total = values.reduce((sum, value) => sum + value, 0);
	return metric.aggregation === 'sum' ? total : total / values.length;
}
export function metricStanding(
	metric: Metric,
	reports: readonly Report[],
	team: number,
) {
	const byTeam = new Map<number, Report[]>();
	for (const report of reports) {
		const group = byTeam.get(report.team) ?? [];
		group.push(report);
		byTeam.set(report.team, group);
	}
	const value = metricResult(metric, byTeam.get(team) ?? []);
	const results = [...byTeam.values()]
		.map((group) => metricResult(metric, group))
		.filter((result) => result !== undefined);
	const rank =
		value === undefined
			? undefined
			: 1 +
				results.filter((result) =>
					metric.direction === 'lower' ? result < value : result > value,
				).length;
	return {
		value,
		rank,
		total: results.length,
		average: results.length
			? results.reduce((sum, result) => sum + result, 0) / results.length
			: undefined,
	};
}
export function isAnswered<T extends Answer>(
	answer: T | null | undefined,
): answer is T {
	return (
		answer != null &&
		(typeof answer === 'string'
			? answer.trim() !== ''
			: typeof answer === 'number'
				? Number.isFinite(answer)
				: true)
	);
}
export function distribution(
	options: readonly Option[],
	answers: readonly Answer[],
) {
	return options.map((option) => ({
		...option,
		percent: answers.length
			? (100 *
					answers.filter((answer) =>
						Array.isArray(answer)
							? answer.includes(option.id)
							: answer === option.id,
					).length) /
				answers.length
			: 0,
	}));
}
export function answerText(question: Question, answer: Answer): string {
	const label = (id: string) =>
		question.options?.find((option) => option.id === id)?.label ?? id;
	if (typeof answer === 'boolean') return answer ? 'Yes' : 'No';
	if (typeof answer === 'number')
		return question.max ? `${answer}/${question.max}` : String(answer);
	if (typeof answer === 'string') return label(answer);
	return answer.map(label).join(', ') || 'None selected';
}
export function robotPhotos(data: LookupData, team: Team, source: Source) {
	const build = team.builds?.[source.id] ?? source.build;
	return data.photos
		.filter(
			(photo) =>
				photo.team === team.number &&
				photo.season === source.season &&
				photo.build === build,
		)
		.map((photo) => photo.url);
}

export function robotPhoto(data: LookupData, team: Team, source: Source) {
	return robotPhotos(data, team, source)[0];
}
