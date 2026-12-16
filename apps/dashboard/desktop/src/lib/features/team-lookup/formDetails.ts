import type { Answer, Form, Question, Report } from './model.ts';

export type FormMetricPoint = { id: string; label: string; value: number };
export type FormMetricDetail = {
	name: string;
	maximum?: number;
	points: FormMetricPoint[];
};
export type FormBreakdownReport = {
	id: string;
	label: string;
	segments: string[];
};
export type FormBreakdownDetail = {
	name: string;
	options: { id: string; label: string }[];
	reports: FormBreakdownReport[];
};

export function formMetricDetail(
	form: Form,
	question: Question,
	answers: readonly { report: Report; answer: Answer }[],
): FormMetricDetail {
	return {
		name: form.label,
		maximum: question.max,
		points: answers.flatMap(({ report, answer }, index) =>
			typeof answer === 'number' && Number.isFinite(answer)
				? [{ id: report.id, label: `R${index + 1}`, value: answer }]
				: [],
		),
	};
}

export function formBreakdownDetail(
	form: Form,
	question: Question,
	answers: readonly { report: Report; answer: Answer }[],
): FormBreakdownDetail {
	const options =
		question.kind === 'boolean'
			? [
					{ id: 'yes', label: 'Yes' },
					{ id: 'no', label: 'No' },
				]
			: [...(question.options ?? [])];
	const known = new Set(options.map((option) => option.id));
	return {
		name: form.label,
		options,
		reports: answers.map(({ report, answer }) => {
			const values =
				typeof answer === 'boolean'
					? [answer ? 'yes' : 'no']
					: typeof answer === 'string'
						? [answer]
						: Array.isArray(answer)
							? answer
							: [];
			return {
				id: report.id,
				label: [report.match ?? 'Form response', report.scouter]
					.filter(Boolean)
					.join(' · '),
				segments: [...new Set(values.filter((value) => known.has(value)))],
			};
		}),
	};
}
