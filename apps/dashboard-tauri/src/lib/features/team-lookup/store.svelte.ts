import { demoLookup } from '#lib/features/team-lookup/demo.ts';
import type { LookupData } from '#lib/features/team-lookup/model.ts';

export class TeamLookupStore {
	constructor(readonly data: LookupData = demoLookup) {}
	team = $state(8033);
	source = $state('regional');
	tab = $state('Metrics');
	form = $state<string>();
	scrolls: Record<string, number> = {};
	noteEdits = $state<Record<string, string>>({});
}
