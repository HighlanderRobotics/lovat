import { lovatAPI, raise } from '#lib/api/client.ts';
import type { DraftPlan } from './live-draft.ts';

interface Resource {
	id: string;
	revision: string;
	value: DraftPlan & { id: string; eventId: string };
}
const path = (event: string) =>
	'/v1/manager/workspace/live-drafts/' + encodeURIComponent(event);

export async function readSharedDraft(event: string): Promise<Resource | null> {
	const response = await lovatAPI.resource('GET', path(event));
	if (response.status === 404) return null;
	if (!response.ok) raise(response, 'Could not load the shared draft.');
	return response.json<Resource>();
}
export async function writeSharedDraft(
	event: string,
	plan: DraftPlan,
	revision: string,
	commandId: string,
): Promise<Resource> {
	const response = await lovatAPI.resource(
		'PUT',
		path(event),
		{ id: event, eventId: event, ...plan },
		{ 'If-Match': '"' + revision + '"', 'Idempotency-Key': commandId },
	);
	if (!response.ok) raise(response, 'Could not save the shared draft.');
	return response.json<Resource>();
}
