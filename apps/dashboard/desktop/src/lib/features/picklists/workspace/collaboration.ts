import { lovatAPI, raise } from '#lib/api/client.ts';
import type { Assessments } from '../planning.ts';
import { defaultPicklistColumns } from './metrics.ts';

export type NoteLease = {
	clientId: string;
	actor: string;
	editor: string;
	expiresAt: number;
};
export type AccessLevel = 'edit' | 'view' | 'none';
export type PicklistPermissions = {
	leads: AccessLevel;
	members: AccessLevel;
	users: { id: string; access: AccessLevel }[];
};
export const defaultPermissions = (): PicklistPermissions => ({
	leads: 'edit',
	members: 'view',
	users: [],
});
export type Workspace = {
	id: string;
	eventId: string;
	listId: string;
	name: string;
	mode: 'manual' | 'weighted';
	teams: number[];
	removedTeams?: number[];
	columns: string[];
	columnOrder?: string[];
	noteColumns: { id: string; name: string }[];
	notes: Record<string, string>;
	pinned: number[];
	assessments: Assessments;
	criteria: { metric: string; weight: number }[];
	layouts: { name: string; columns: string[] }[];
	leases: Record<string, NoteLease>;
	clientId: string;
	change: 'edit' | 'lease' | 'restore';
	restoreRevision?: string;
	permissions?: PicklistPermissions;
};
export type WorkspaceRecord = {
	id: string;
	revision: string;
	value: Workspace;
	deleted: boolean;
	access?: AccessLevel;
	canShare?: boolean;
};
const base = '/v1/manager/workspace/picklist-workspaces';
const path = (id: string) => base + '/' + encodeURIComponent(id);
export function newWorkspace(
	eventId: string,
	listId: string,
	name: string,
	ordered: number[],
	roster: number[],
	clientId: string,
): Workspace {
	const allowed = new Set(roster);
	return {
		id: eventId + ':' + listId,
		eventId,
		listId,
		name,
		mode: 'manual',
		teams: [...new Set([...ordered.filter((n) => allowed.has(n)), ...roster])],
		columns: [...defaultPicklistColumns],
		noteColumns: [{ id: crypto.randomUUID(), name: 'Notes' }],
		notes: {},
		pinned: [],
		assessments: {},
		criteria: [],
		layouts: [],
		leases: {},
		clientId,
		change: 'edit',
	};
}
export async function readWorkspace(
	id: string,
): Promise<WorkspaceRecord | null> {
	const r = await lovatAPI.resource('GET', path(id));
	if (r.status === 404) return null;
	if (!r.ok) raise(r, 'Could not read picklist workspace.');
	return r.json<WorkspaceRecord>();
}
export async function listWorkspaces(
	eventId: string,
): Promise<WorkspaceRecord[]> {
	let skip: number | null = 0;
	const result: WorkspaceRecord[] = [];
	for (let page = 0; page < 50 && skip !== null; page++) {
		const r = await lovatAPI.resource(
			'GET',
			base + '?eventId=' + encodeURIComponent(eventId) + '&skip=' + skip,
		);
		if (r.status === 404) return [];
		if (!r.ok) raise(r, 'Could not list shared picklists.');
		const data = r.json<{
			items: WorkspaceRecord[];
			nextSkip: number | null;
		}>();
		result.push(
			...data.items.filter((x) => !x.deleted && x.value.eventId === eventId),
		);
		skip = data.nextSkip;
	}
	return result;
}
export async function writeWorkspace(
	value: Workspace,
	revision: string,
	commandId = crypto.randomUUID(),
): Promise<WorkspaceRecord> {
	const r = await lovatAPI.resource('PUT', path(value.id), value, {
		'If-Match': '"' + revision + '"',
		'Idempotency-Key': commandId,
	});
	if (!r.ok) raise(r, 'Could not save picklist.');
	return r.json<WorkspaceRecord>();
}
export async function workspaceHistory(
	id: string,
): Promise<{ revision: string; createdAt: string }[]> {
	const r = await lovatAPI.resource('GET', path(id) + '/history');
	if (!r.ok) raise(r, 'Could not read picklist history.');
	return r.json<{ items: { revision: string; createdAt: string }[] }>().items;
}
export async function workspaceRevision(
	id: string,
	revision: string,
): Promise<Workspace> {
	const r = await lovatAPI.resource(
		'GET',
		path(id) + '/history/' + encodeURIComponent(revision),
	);
	if (!r.ok) raise(r, 'Could not read historical picklist.');
	return r.json<Workspace>();
}
export function moveOrder(
	teams: readonly number[],
	team: number,
	to: number,
): number[] {
	const i = teams.indexOf(team),
		j = teams.indexOf(to);
	if (i < 0 || j < 0 || i === j) return [...teams];
	const next = [...teams];
	next.splice(i, 1);
	next.splice(j, 0, team);
	return next;
}
export function mergeDraftOrder(
	draft: readonly number[],
	current: readonly number[],
): number[] {
	const allowed = new Set(current);
	return [...new Set([...draft.filter((n) => allowed.has(n)), ...current])];
}
export function activeLease(doc: Workspace, key: string, now = Date.now()) {
	const lease = doc.leases[key];
	return lease && lease.expiresAt > now ? lease : undefined;
}

/** Old workspaces retain their stored column ID; only the default label changes. */
export function noteColumnLabel(name: string): string {
	return name === 'Selection notes' ? 'Notes' : name;
}

/** Saving a draft after lease expiry must not silently replace a newer note. */
export function noteDraftChanged(
	opening: string,
	latest: string | undefined,
	draft: string,
): boolean {
	return (latest ?? '') !== opening && (latest ?? '') !== draft.trim();
}

/** Pick and team are pinned identity columns. All other table columns can move. */
export function orderedTableColumns(
	doc: Pick<Workspace, 'columns' | 'noteColumns' | 'columnOrder'>,
	metricIds: readonly string[],
): string[] {
	const custom = [
		...metricIds.filter((id) => id !== 'rank'),
		...doc.noteColumns.map((c) => c.id),
	];
	const ids = doc.columnOrder ?? ['pick-score', 'record', ...custom];
	const allowed = new Set(['pick-score', 'record', ...custom]);
	return [...new Set([...ids.filter((id) => allowed.has(id)), ...custom])];
}
