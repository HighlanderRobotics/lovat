import type { GameMatchIdentity } from '#lib/models/match.ts';
import { MatchType } from '#lib/models/match.ts';

export const allianceStations = ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'] as const;

type AllianceStation = (typeof allianceStations)[number];
export type AllianceAvailability = {
	looking: boolean;
	note: string | null;
	contact: string | null;
};
export type AllianceTeam = AllianceAvailability & {
	teamNumber: number;
	name: string;
	allianceId: string | null;
};
export type PendingAlliance = {
	id: string;
	allianceId: string;
	teamNumber: number;
	kind: 'invite' | 'request';
	direction: 'incoming' | 'outgoing';
};
export type PartnerShift = {
	teamNumber: number;
	startOrdinal: number;
	endOrdinal: number;
	slots: Record<AllianceStation, string[]>;
};
export type AllianceCoverage = {
	ordinal: number;
	stations: Record<AllianceStation, number[]>;
};
export type ScoutingAlliance = {
	ownTeamNumber: number;
	alliance: { id: string; members: number[] } | null;
	availability: AllianceAvailability;
	teams: AllianceTeam[];
	pending: PendingAlliance[];
	partnerShifts: PartnerShift[];
	coverage: AllianceCoverage[];
};
export type AllianceAction =
	| { action: 'create' | 'leave' }
	| { action: 'availability'; looking: boolean; note: string; contact: string }
	| { action: 'invite'; teamNumber: number }
	| { action: 'request'; allianceId: string }
	| { action: 'accept' | 'decline'; pendingId: string };
export type PartnerScouter = { teamNumber: number; name: string };

// Collection stores qualifications by their real Q number, followed by playoffs.
// Indexing displayed rows would misassign scouts if an official match is missing.
export function scoutingOrdinalMap(matches: readonly GameMatchIdentity[]) {
	const lastQualification = matches.reduce(
		(highest, match) =>
			match.type === MatchType.qualifier
				? Math.max(highest, match.number)
				: highest,
		0,
	);
	return new Map(
		matches.flatMap((match) =>
			match.type === MatchType.practice
				? []
				: [
						[
							match.toMediumKey(),
							match.type === MatchType.qualifier
								? match.number
								: lastQualification + match.number,
						],
					],
		),
	);
}

export function partnerScoutersAt(
	shifts: readonly PartnerShift[],
	ordinal: number | undefined,
	index: number,
): PartnerScouter[] {
	const station = allianceStations[index];
	if (!station || ordinal === undefined) return [];
	const seen = new Set<string>();
	return shifts.flatMap((shift) => {
		if (ordinal < shift.startOrdinal || ordinal > shift.endOrdinal) return [];
		return shift.slots[station].flatMap((name) => {
			const key = JSON.stringify([shift.teamNumber, name]);
			if (seen.has(key)) return [];
			seen.add(key);
			return [{ teamNumber: shift.teamNumber, name }];
		});
	});
}

export function discoveryTeams(data: ScoutingAlliance, query: string) {
	const search = query.trim().toLowerCase();
	const members = new Set(data.alliance?.members);
	return data.teams
		.filter(
			(team) =>
				team.teamNumber !== data.ownTeamNumber &&
				!members.has(team.teamNumber) &&
				(!search ||
					`${team.teamNumber} ${team.name}`.toLowerCase().includes(search)),
		)
		.sort(
			(a, b) =>
				Number(b.looking) - Number(a.looking) || a.teamNumber - b.teamNumber,
		);
}
