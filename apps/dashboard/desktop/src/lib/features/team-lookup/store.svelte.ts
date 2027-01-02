import { lookupData } from '#lib/features/team-lookup/public-results.ts';
import type { LookupData } from '#lib/features/team-lookup/model.ts';

export class TeamLookupStore {
	constructor(readonly data: LookupData = lookupData) {}
	team = $state(8033);
	source = $state<string>();
	tab = $state('Metrics');
	section = $state('Data');
	desktopOverviewTeam: number | undefined;
	connectedSection = $state('Overview');
	form = $state<string>();
	scrolls: Record<string, number> = {};
	noteEdits = $state<Record<string, string>>({});
}
