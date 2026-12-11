import {
	getScouts,
	getScoutReportsByScouter,
	type ScouterReportInfo,
} from '#lib/api/endpoints.ts';
import type { DashboardDataSource } from '#lib/data/source.ts';
import { GameMatchIdentity } from '#lib/models/match.ts';
import type { Scout } from '#lib/models/types.ts';
import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';

const demoArchive = () =>
	loadDraft<Scout[]>('demo', 'scouter-directory:archive', []);
const demoNames = () =>
	loadDraft<Record<string, string>>('demo', 'scouter-directory:names', {});

export async function listScouterDirectory(
	data: DashboardDataSource,
	archived: boolean,
) {
	if (data.kind === 'api') return getScouts(archived);
	const removed = demoArchive();
	const names = demoNames();
	return (
		archived
			? removed
			: [
					...(await data.listScouters()),
					...loadDraft<Scout[]>('demo', 'scouter-directory:added', []),
				].filter((person) => !removed.some((row) => row.id === person.id))
	)
		.map((person) => ({ ...person, name: names[person.id] ?? person.name }))
		.sort((a, b) => a.name.localeCompare(b.name));
}

export function saveDemoScouterName(id: string, name: string) {
	const warning = saveDraft('demo', 'scouter-directory:names', {
		...demoNames(),
		[id]: name,
	});
	if (warning) throw new Error(warning);
}

export function setDemoScouterArchived(person: Scout, archived: boolean) {
	const removed = demoArchive().filter((row) => row.id !== person.id);
	const warning = saveDraft(
		'demo',
		'scouter-directory:archive',
		archived ? [...removed, person] : removed,
	);
	if (warning) throw new Error(warning);
}

// Dedicated synthetic history; report attribution never depends on a mutable display name.
const demoHistory = [
	{
		scouter: 'collin-c',
		reportId: 'demo-scout-report-a',
		key: '2026cadcmp_qm44_0',
		event: 'California District Championship',
		teamNumber: 8033,
		startTime: '2026-04-10T19:00:00Z',
		flagged: true,
	},
	{
		scouter: 'collin-c',
		reportId: 'demo-scout-report-b',
		key: '2026casnf_qm4_0',
		event: 'San Francisco Regional',
		teamNumber: 114,
		startTime: '2026-03-13T18:00:00Z',
	},
	{
		scouter: 'jack-s',
		reportId: 'demo-scout-report-c',
		key: '2026casnf_qm9_0',
		event: 'San Francisco Regional',
		teamNumber: 8433,
		startTime: '2026-03-13T19:00:00Z',
	},
];

export async function listScouterHistory(
	data: DashboardDataSource,
	id: string,
	partition: string,
): Promise<ScouterReportInfo[]> {
	if (data.kind === 'api') return getScoutReportsByScouter(id, 'all-events');
	return demoHistory
		.filter((row) => row.scouter === id)
		.map((row) => ({
			reportId: row.reportId,
			teamNumber: row.teamNumber,
			startTime: row.startTime,
			flagged: loadDraft(
				partition,
				`report-flag:${row.reportId}`,
				row.flagged ?? false,
			),
			matchIdentity: GameMatchIdentity.fromLongKey(row.key, row.event),
		}));
}
