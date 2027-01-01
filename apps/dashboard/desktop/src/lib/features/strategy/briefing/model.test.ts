import { describe, expect, it } from 'vitest';
import type { EventSchedule, ScheduledMatch } from '#lib/data/model.ts';
import type { FormDefinition } from '#lib/features/forms/domain.ts';
import type { Note } from '#lib/api/endpoints.ts';
import { GameMatchIdentity } from '#lib/models/match.ts';
import {
	allianceFor,
	briefingLines,
	normalizeBriefing,
	partnerHistory,
	priorNotes,
	readinessChecklist,
	workspacePitForms,
} from './model.ts';

const base: ScheduledMatch = {
	key: 'e_qm1',
	label: 'Q1',
	number: 1,
	red: [1, 2, 3],
	blue: [4, 5, 6],
	level: 'qualification',
	phase: 'completed',
	redStations: [
		{ team: 1, scouter: null, submitted: false, externalReports: 2 },
	],
	blueStations: [],
	startTime: null,
};
const match = {
	...base,
	key: 'e_qm3',
	label: 'Q3',
	number: 3,
	phase: 'upcoming' as const,
};
const schedule: EventSchedule = {
	eventId: 'e',
	matches: [
		base,
		{ ...base, key: 'e_qm2', label: 'Q2', number: 2, phase: 'in-progress' },
		match,
		{ ...base, key: 'e_qm4', label: 'Q4', number: 4 },
	],
	breaks: [],
};
const note = (key: string): Note => ({
	body: 'observed',
	author: null,
	uuid: null,
	type: 'breakDescription',
	matchIdentity: GameMatchIdentity.fromLongKey(key),
});
describe('match readiness brief', () => {
	it('does not count future, current, or other-event matches as evidence', () => {
		expect(partnerHistory(schedule, 'e', match, 1)).toEqual({
			matches: 1,
			scouted: 1,
			latest: 'Q1',
		});
		expect(partnerHistory(schedule, 'other', match, 1)).toBeNull();
		expect(partnerHistory(schedule, 'e', match, 2)).toEqual({
			matches: 1,
			scouted: 0,
			latest: 'Q1',
		});
		expect(
			priorNotes(
				[note('e_qm1_1'), note('e_qm2'), note('e_qm4'), note('other_qm1')],
				schedule,
				'e',
				match,
				1,
			).map((n) => n.matchIdentity.toMediumKey()),
		).toEqual(['e_qm1']);
		expect(allianceFor(match, 5)).toEqual([4, 5, 6]);
		expect(allianceFor(match, 9)).toEqual([]);
	});
	it('normalizes fields and confirmation, removes unrelated participants and preserves blank versus evidence', () => {
		const value = normalizeBriefing(
			{
				priority: 'Focus bonus',
				roles: { 1: 'Support', 999: 'Outside' },
				checks: [0, 0, 1, -1, 9],
				confirmed: true,
			},
			[1, 2],
		);
		expect(value.roles).toEqual({ 1: 'Support', 2: '' });
		expect(value.confirmed).toBe(false);
		expect(briefingLines(value, [1, 2], new Map())).toContain(
			'RP priorities: Focus bonus',
		);
		expect(
			normalizeBriefing(
				{
					checks: readinessChecklist.map((_, index) => index),
					confirmed: true,
				},
				[1],
			).confirmed,
		).toBe(true);
	});
	it('counts only committed workspace team-target forms and nonvoided responses for the selected team', () => {
		const form = {
			id: 'f',
			name: 'Pit',
			committed: true,
			target: 'team',
			responses: [
				{ formId: 'f', team: 1, tournamentKey: '2026test' },
				{ formId: 'f', team: 1 },
				{ formId: 'f', team: 1, tournamentKey: '2026other' },
				{ formId: 'f', team: 1, tournamentKey: '2026test', voided: true },
				{ formId: 'f', team: 2 },
				{ formId: 'other', team: 1 },
			],
		} as FormDefinition;
		expect(
			workspacePitForms(
				[
					form,
					{ ...form, id: 'x', target: 'match' },
					{ ...form, id: 'y', committed: false },
					{ ...form, id: 'z', local: true },
				],
				1,
				'2026test',
			),
		).toEqual([{ id: 'f', name: 'Pit', responses: 1 }]);
	});
});
