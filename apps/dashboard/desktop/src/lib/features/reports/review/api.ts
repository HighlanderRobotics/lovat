import type {
	ReportReviewInput,
	ReportReviewSaveResult,
	ReportReviewSnapshot,
} from '@lovat/contracts';
import { lovatAPI, raise } from '#lib/api/client.ts';
const path = (report: string) =>
	'/v1/manager/scoutreports/' + encodeURIComponent(report) + '/review';

export async function loadReportReview(
	report: string,
	skip = 0,
): Promise<ReportReviewSnapshot> {
	const response = await lovatAPI.resource(
		'GET',
		path(report) + (skip ? '?skip=' + skip : ''),
	);
	if (!response.ok)
		raise(response, 'Review history is not available for this report.');
	const data = response.json<ReportReviewSnapshot>();
	if (
		data.reportId !== report ||
		typeof data.revision !== 'string' ||
		!Array.isArray(data.history) ||
		!Array.isArray(data.events) ||
		!data.raw
	)
		throw new Error('Invalid report review response.');
	return data;
}
export async function saveReportReview(
	report: string,
	expected: string,
	command: ReportReviewInput,
	commandId: string,
): Promise<ReportReviewSaveResult> {
	const response = await lovatAPI.resource('PUT', path(report), command, {
		'If-Match': JSON.stringify(expected),
		'Idempotency-Key': commandId,
	});
	if (!response.ok) raise(response, 'Could not save report review.');
	const data = response.json<ReportReviewSaveResult>();
	if (!data.entry || data.entry.revision !== data.revision)
		throw new Error('Review receipt is unavailable.');
	return data;
}
