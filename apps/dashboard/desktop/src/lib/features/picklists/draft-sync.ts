import { lovatAPI, raise } from '#lib/api/client.ts';
import type { DraftPlan } from './live-draft.ts';

export interface Resource {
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
export class DraftSyncError extends Error {
	constructor(readonly status: number) {
		super(
			status === 409 || status === 412
				? 'The shared draft changed elsewhere. Your local picks have not overwritten it.'
				: 'Could not save the shared draft.',
		);
	}
}
export type DraftJournal = {
	revision: string;
	working: DraftPlan;
	sent?: { commandId: string; plan: DraftPlan };
};
export function prepareWrite(journal: DraftJournal, commandId: string) {
	return {
		...journal,
		sent: journal.sent ?? { commandId, plan: journal.working },
	};
}
export function acknowledgeWrite(
	journal: DraftJournal,
	revision: string,
): DraftJournal | null {
	return JSON.stringify(journal.working) === JSON.stringify(journal.sent?.plan)
		? null
		: { revision, working: journal.working };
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
	if (!response.ok) throw new DraftSyncError(response.status);
	return response.json<Resource>();
}
