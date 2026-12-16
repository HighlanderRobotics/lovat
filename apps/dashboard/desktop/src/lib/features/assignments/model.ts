import type { TeamAssignment, TeamBranding } from '#lib/data/model.ts';
import { UNASSIGNED } from '#lib/data/coverage.ts';

export interface AssignmentTeam {
	id: string;
	number: string;
	name: string;
	logo?: string;
	branding?: TeamBranding;
	/** A scouter name, or `Unassigned`. */
	assignee: string;
	submitted?: boolean;
}

export function toAssignmentTeam(item: TeamAssignment): AssignmentTeam {
	return {
		id: `team:${item.team.number}`,
		number: String(item.team.number),
		name: item.team.name,
		logo: item.team.branding.logo ?? item.team.branding.photo,
		branding: item.team.branding,
		assignee: item.assignee ?? UNASSIGNED,
		submitted: item.submitted,
	};
}
