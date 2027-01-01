import {
	readTeamSwitchOptions,
	type TeamSwitchOption,
} from '@lovat/dashboard-core';
export interface Team {
	displayNumber?: string;
	robotBuildId?: string;
	parentTeamNumber?: number;
	name: string;
	number: number;
}

export interface Scout {
	name: string;
	id: string;
}

export function scoutFromJson(json: { name: string; uuid: string }): Scout {
	return { name: json.name, id: json.uuid };
}

/** Legacy `/v1` wire role. Map through `#lib/contracts/roles.ts` before use. */
export type UserRole = 'ANALYST' | 'SCOUTING_LEAD';

/** Product labels: Scouting Lead is now Admin and Analyst is now Member. */
export const userRoleNames: Record<UserRole, string> = {
	ANALYST: 'Member',
	SCOUTING_LEAD: 'Admin',
};

export interface LovatUserProfile {
	teamContext?: string;
	canLinkGoogle?: boolean;
	switchTeams?: TeamSwitchOption[];
	email: string;
	username?: string | null;
	team?: Team | null;
	role?: UserRole | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function userProfileFromJson(json: any): LovatUserProfile {
	return {
		email: json.email,
		username: json.username,
		team: json.team
			? { name: json.team.team.name, number: json.team.team.number }
			: null,
		role: json.role ?? null,
		...(json.canLinkGoogle === true ? { canLinkGoogle: true } : {}),
		...(typeof json.teamContext === 'string'
			? { teamContext: json.teamContext }
			: {}),
		...(readTeamSwitchOptions(json.switchTeams)
			? { switchTeams: readTeamSwitchOptions(json.switchTeams) }
			: {}),
	};
}

export enum RobotRole {
	cycling,
	scoring,
	feeding,
	defending,
	immobile,
}

export const robotRoleNames = [
	'Cycling',
	'Scoring',
	'Feeding',
	'Defending',
	'Immobile',
];
export const robotRoleIcons = [
	'loop',
	'sports_score',
	'conveyor_belt',
	'shield',
	'dangerous',
];

export type RegistrationStatus =
	| 'NOT_STARTED'
	| 'PENDING'
	| 'PENDING_EMAIL_VERIFICATION'
	| 'PENDING_WEBSITE'
	| 'PENDING_TEAM_VERIFICATION'
	| 'REGISTERED_OFF_TEAM'
	| 'REGISTERED_ON_TEAM';

export const registrationIsPending = (s: RegistrationStatus) =>
	[
		'PENDING',
		'PENDING_EMAIL_VERIFICATION',
		'PENDING_TEAM_VERIFICATION',
	].includes(s);

export const registrationIsOnTeam = (s: RegistrationStatus) =>
	[
		'PENDING_EMAIL_VERIFICATION',
		'PENDING_WEBSITE',
		'PENDING_TEAM_VERIFICATION',
		'REGISTERED_ON_TEAM',
	].includes(s);

export interface RegistrationStatusResponse {
	status: RegistrationStatus;
	teamEmail: string | null;
}
