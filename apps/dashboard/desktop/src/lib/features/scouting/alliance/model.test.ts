import { GameMatchIdentity, MatchType } from '#lib/models/match.ts';
import { describe, expect, it } from 'vitest';
import {
	discoveryTeams,
	partnerScoutersAt,
	scoutingOrdinalMap,
	type AllianceTeam,
	type PartnerShift,
	type ScoutingAlliance,
} from './model.ts';

function shift(
	teamNumber: number,
	startOrdinal: number,
	endOrdinal: number,
	name: string,
): PartnerShift {
	return {
		teamNumber,
		startOrdinal,
		endOrdinal,
		slots: { R1: [name], R2: [], R3: [], B1: [], B2: [], B3: [] },
	};
}

function team(teamNumber: number, name: string, looking = false): AllianceTeam {
	return {
		teamNumber,
		name,
		looking,
		note: null,
		contact: null,
		allianceId: null,
	};
}

describe('scouting alliance dashboard projections', () => {
	it('uses actual qualification numbers and the legacy playoff offset even when matches are missing', () => {
		const match = (type: MatchType, number: number) =>
			new GameMatchIdentity(type, number, '2026example');
		const schedule = [
			match(MatchType.practice, 1),
			match(MatchType.qualifier, 2),
			match(MatchType.qualifier, 4),
			match(MatchType.elimination, 3),
		];
		const ordinals = scoutingOrdinalMap(schedule);
		expect(ordinals.has(schedule[0].toMediumKey())).toBe(false);
		expect(
			schedule.slice(1).map((row) => ordinals.get(row.toMediumKey())),
		).toEqual([2, 4, 7]);
	});

	it('includes only the nominated station and inclusive match ordinals', () => {
		const schedule = [shift(7174, 4, 7, 'Morgan')];
		expect(partnerScoutersAt(schedule, 3, 0)).toEqual([]);
		expect(partnerScoutersAt(schedule, 4, 1)).toEqual([]);
		expect(partnerScoutersAt(schedule, 7, 0)).toEqual([
			{ teamNumber: 7174, name: 'Morgan' },
		]);
		expect(partnerScoutersAt(schedule, 8, 0)).toEqual([]);
	});

	it('does not merge partners with identical display names across different teams', () => {
		const schedule = [
			shift(7174, 4, 7, 'Morgan'),
			shift(7174, 6, 9, 'Morgan'),
			shift(8033, 4, 8, 'Morgan'),
		];
		expect(partnerScoutersAt(schedule, 6, 0)).toEqual([
			{ teamNumber: 7174, name: 'Morgan' },
			{ teamNumber: 8033, name: 'Morgan' },
		]);
	});

	it('puts looking teams first, excludes current members and searches by number or name', () => {
		const data: ScoutingAlliance = {
			ownTeamNumber: 8033,
			alliance: { id: 'alliance', members: [8033, 7174] },
			availability: { looking: false, note: null, contact: null },
			teams: [
				team(8033, 'Test Own', true),
				team(7174, 'Test Partner', true),
				team(1, 'Test Discovery'),
				team(22, 'Example Ready', true),
			],
			pending: [],
			partnerShifts: [],
			coverage: [],
		};
		expect(discoveryTeams(data, '').map((entry) => entry.teamNumber)).toEqual([
			22, 1,
		]);
		expect(
			discoveryTeams(data, 'ready').map((entry) => entry.teamNumber),
		).toEqual([22]);
		expect(discoveryTeams(data, '1').map((entry) => entry.teamNumber)).toEqual([
			1,
		]);
	});
});
