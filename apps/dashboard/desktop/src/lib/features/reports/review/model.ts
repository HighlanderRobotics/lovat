import type {
	ReportReviewField,
	ReportReviewInput,
	ReportReviewSnapshot,
	ReportReviewValue,
} from '@lovat/contracts';
export const fields: { value: ReportReviewField; label: string }[] = [
	{ value: 'notes', label: 'Scout note' },
	{ value: 'robotIssue', label: 'Robot issue' },
	{ value: 'autoClimb', label: 'Auto climb' },
	{ value: 'endgameClimb', label: 'Endgame climb' },
	{ value: 'eventTime', label: 'Event time (seconds)' },
	{ value: 'eventQuantity', label: 'Event quantity' },
	{ value: 'disposition', label: 'Review disposition' },
];
export const options = {
	autoClimb: ['NOT_ATTEMPTED', 'FAILED', 'SUCCEEDED'],
	endgameClimb: ['NOT_ATTEMPTED', 'FAILED', 'L1', 'L2', 'L3'],
	disposition: ['reviewed_as_captured', 'needs_rescout'],
} as const;
export const fieldLabel = (field: ReportReviewField) =>
	fields.find((row) => row.value === field)?.label ?? field;
export const valueLabel = (value: ReportReviewValue) =>
	value === null ? 'Not recorded' : value === '' ? 'Empty' : String(value);
export const enumLabel = (value: ReportReviewValue) =>
	valueLabel(value)
		.replaceAll('_', ' ')
		.replace(/^reviewed as captured$/, 'Reviewed as captured')
		.replace(/^needs rescout$/, 'Needs rescout');
export const displayReviewValue = (
	field: ReportReviewField,
	value: ReportReviewValue,
) =>
	['autoClimb', 'endgameClimb', 'disposition'].includes(field)
		? enumLabel(value)
		: valueLabel(value);
export function availableEvents(
	data: ReportReviewSnapshot | undefined,
	field: ReportReviewField,
) {
	return (data?.events ?? []).filter(
		(event) =>
			field !== 'eventQuantity' ||
			['STOP_SCORING', 'STOP_FEEDING', 'INTAKE', 'OUTTAKE'].includes(
				event.action,
			),
	);
}
export function originalValue(
	data: ReportReviewSnapshot | undefined,
	field: ReportReviewField,
	eventId: string,
): ReportReviewValue {
	if (!data || field === 'disposition') return null;
	if (field === 'eventTime' || field === 'eventQuantity') {
		const event = availableEvents(data, field).find(
			(row) => row.id === eventId,
		);
		return field === 'eventTime'
			? (event?.timeSeconds ?? null)
			: (event?.quantity ?? null);
	}
	return data.raw[field];
}
export function reviewCommand(
	data: ReportReviewSnapshot,
	field: ReportReviewField,
	eventId: string,
	value: string | number | undefined,
	reason: string,
	evidence: string,
): ReportReviewInput | null {
	const justification = reason.trim();
	if (
		!justification ||
		justification.length > 2000 ||
		evidence.trim().length > 2000
	)
		return null;
	const common = { reason: justification, evidence: evidence.trim() };
	if (field === 'notes' || field === 'robotIssue') {
		if (typeof value !== 'string' || value.length > 5000) return null;
		return field === 'notes'
			? { ...common, field, value }
			: { ...common, field, value: value === '' ? null : value };
	}
	if (
		field === 'autoClimb' &&
		options.autoClimb.some((option) => option === value)
	)
		return {
			...common,
			field,
			value: value as (typeof options.autoClimb)[number],
		};
	if (
		field === 'endgameClimb' &&
		options.endgameClimb.some((option) => option === value)
	)
		return {
			...common,
			field,
			value: value as (typeof options.endgameClimb)[number],
		};
	if (
		field === 'disposition' &&
		options.disposition.some((option) => option === value)
	)
		return {
			...common,
			field,
			value: value as (typeof options.disposition)[number],
		};
	if (field === 'eventTime' || field === 'eventQuantity') {
		const validEvent = availableEvents(data, field).some(
			(row) => row.id === eventId,
		);
		if (
			!validEvent ||
			typeof value !== 'number' ||
			!Number.isFinite(value) ||
			value < 0 ||
			(field === 'eventTime'
				? value > 300
				: !Number.isInteger(value) || value > 100000)
		)
			return null;
		return { ...common, field, eventId, value };
	}
	return null;
}
