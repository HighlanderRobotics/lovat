import { describe, expect, it } from 'vitest';
import { acknowledgeWrite, prepareWrite } from './draft-sync.ts';
import {
	canRecord,
	draftAlliances,
	draftStatus,
	draftTurn,
	projectedCaptains,
	prepareDraftTurn,
	newDraft,
	parseDraft,
	recordDraft,
	undoDraft,
	upgradePracticeSetup,
	orderDraftTeams,
	type DraftPlan,
} from './live-draft.ts';

const draft = (): DraftPlan => ({
	...newDraft([11, 12, 13, 14, 15, 16]),
	allianceCount: 2,
});
describe('live alliance selection', () => {
	it('validates captain setup, forwards first picks, then reverses and records skipped picks', () => {
		let plan = draft();
		expect(canRecord(plan, { team: 11, slot: 'captain', alliance: 2 })).toBe(
			false,
		);
		plan = recordDraft(plan, { team: 11, slot: 'captain', alliance: 1 });
		expect(draftTurn(plan)).toMatchObject({ alliance: 1, slot: 'first' });
		expect(canRecord(plan, { team: 12, slot: 'captain', alliance: 2 })).toBe(
			false,
		);
		plan = recordDraft(plan, { slot: 'skip-first', alliance: 1 });
		plan = recordDraft(plan, { team: 12, slot: 'captain', alliance: 2 });
		plan = recordDraft(plan, { team: 13, slot: 'first', alliance: 2 });
		expect(draftTurn(plan)).toMatchObject({ alliance: 2, slot: 'second' });
		plan = recordDraft(plan, { team: 14, slot: 'second', alliance: 2 });
		plan = recordDraft(plan, { team: 15, slot: 'second', alliance: 1 });
		expect(draftTurn(plan)).toBeNull();
		expect(draftAlliances(plan)[0]).toMatchObject({
			first: 'skipped',
			second: 15,
		});
		expect(draftTurn(undoDraft(plan))).toMatchObject({
			alliance: 1,
			slot: 'second',
		});
	});
	it('makes declined captain eligibility explicit, and does not make declined teams eligible as partners', () => {
		const plan = recordDraft(draft(), { team: 11, slot: 'declined' });
		const captain = { team: 11, slot: 'captain', alliance: 1 } as const;
		expect(draftStatus(plan, 11)).toBe('Declined');
		expect(canRecord(plan, captain)).toBe(false);
		const allowed = recordDraft(
			{ ...plan, allowDeclinedCaptains: true },
			captain,
		);
		expect(draftStatus(allowed, 11)).toBe('Captain · A1');
		expect(canRecord(allowed, { team: 11, slot: 'first', alliance: 2 })).toBe(
			false,
		);
		expect(parseDraft(allowed, [], undefined).actions).toEqual(allowed.actions);
	});
	it('projects leads from qualification standings, promotes a picked lead, and keeps decline eligibility', () => {
		let plan: DraftPlan = {
			...newDraft([16, 15, 14, 13, 12, 11], [11, 12, 13, 14, 15, 16]),
			allianceCount: 2,
		};
		expect([...projectedCaptains(plan)]).toEqual([
			[1, 11],
			[2, 12],
		]);
		expect(draftTurn(prepareDraftTurn(plan))).toMatchObject({
			alliance: 1,
			slot: 'first',
			captain: 11,
		});
		expect(plan.actions).toHaveLength(0);
		expect(canRecord(plan, { team: 16, slot: 'captain', alliance: 1 })).toBe(
			false,
		);
		plan = recordDraft(prepareDraftTurn(plan), {
			team: 12,
			slot: 'first',
			alliance: 1,
		});
		expect([...projectedCaptains(plan)]).toEqual([[2, 13]]);
		expect(draftTurn(prepareDraftTurn(plan))).toMatchObject({
			alliance: 2,
			slot: 'first',
			captain: 13,
		});
		const declinedLead = recordDraft(
			{ ...newDraft([16, 15, 14], [11, 12, 13, 14, 15, 16]), allianceCount: 2 },
			{ team: 12, slot: 'declined' },
		);
		expect(projectedCaptains(declinedLead).get(2)).toBe(12);
		let declinePlan = recordDraft(prepareDraftTurn(declinedLead), {
			team: 14,
			slot: 'first',
			alliance: 1,
		});
		expect(draftTurn(prepareDraftTurn(declinePlan))).toMatchObject({
			captain: 12,
			alliance: 2,
			slot: 'first',
		});
		expect(
			canRecord(prepareDraftTurn(declinePlan), {
				team: 12,
				slot: 'first',
				alliance: 2,
			}),
		).toBe(false);
		const declinedNonLead = recordDraft(
			{ ...newDraft([], [11, 12, 13, 14, 15, 16]), allianceCount: 2 },
			{ team: 13, slot: 'declined' },
		);
		expect(
			projectedCaptains(
				recordDraft(prepareDraftTurn(declinedNonLead), {
					team: 12,
					slot: 'first',
					alliance: 1,
				}),
			).get(2),
		).toBe(14);
		expect(parseDraft(plan, [], undefined).actions).toEqual(plan.actions);
	});
	it('upgrades only untouched old drafts and preserves started captain-first legacy records', () => {
		const old = {
			baseline: [11, 12],
			actions: [],
			format: 'serpentine',
			allianceCount: 2,
		};
		expect(parseDraft(old, [], undefined, [11, 12]).format).toBe(
			'frc-sequential',
		);
		const started = {
			...old,
			actions: [
				{ team: 11, slot: 'captain', alliance: 1 },
				{ team: 12, slot: 'captain', alliance: 2 },
			],
		};
		expect(parseDraft(started, [], undefined, [11, 12]).actions).toEqual(
			started.actions,
		);
		expect(parseDraft(started, [], undefined).format).toBe('serpentine');
	});
	it('does not reinterpret the order of saved legacy boards', () => {
		const action = { team: 14, slot: 'captain', alliance: 4 } as const;
		expect(
			parseDraft({ baseline: [14], actions: [action] }, [], undefined).actions,
		).toEqual([action]);
	});
	it('preserves the exact sent write when continuing to edit offline, and chains only after acknowledgment', () => {
		const original = draft();
		const sent = prepareWrite(
			{ revision: '17', working: original },
			'fixed-key',
		);
		const later = recordDraft(original, {
			team: 11,
			slot: 'captain',
			alliance: 1,
		});
		const offline = { ...sent, working: later };
		expect(prepareWrite(offline, 'not-used').sent).toEqual({
			commandId: 'fixed-key',
			plan: original,
		});
		expect(acknowledgeWrite(offline, '18')).toEqual({
			revision: '18',
			working: later,
		});
		expect(acknowledgeWrite(sent, '18')).toBeNull();
	});
});

it('upgrades a legacy captain-only practice setup without altering completed picks', () => {
	const order = [11, 12, 13, 14, 15, 16];
	const old = {
		...newDraft([...order].reverse()),
		format: 'serpentine' as const,
		allianceCount: 2,
		actions: [{ team: 16, slot: 'captain' as const, alliance: 1 }],
	};
	const upgraded = upgradePracticeSetup(old, order);
	expect(upgraded.actions).toHaveLength(0);
	expect(upgraded.baseline).toEqual(old.baseline);
	expect(draftTurn(prepareDraftTurn(upgraded))).toMatchObject({
		alliance: 1,
		captain: 11,
		slot: 'first',
	});
	expect(old.actions).toHaveLength(1);
	const started = {
		...old,
		actions: [
			...old.actions,
			{ team: 15, slot: 'first' as const, alliance: 1 },
		],
	};
	expect(upgradePracticeSetup(started, order)).toBe(started);
	expect(upgradePracticeSetup(old, undefined)).toBe(old);
	expect(
		parseDraft(newDraft([16, 15, 14]), [], undefined, order).qualificationOrder,
	).toEqual(order);
	expect(orderDraftTeams([16, 99, 13, 11, 88], order)).toEqual([
		11, 13, 16, 99, 88,
	]);
});

it('undoes one accepted ranked first pick and the automatic captain confirmation together', () => {
	const plan = {
		...newDraft([11, 12, 13, 14, 15, 16], [11, 12, 13, 14, 15, 16]),
		allianceCount: 2,
	};
	const first = recordDraft(prepareDraftTurn(plan), {
		team: 12,
		slot: 'first',
		alliance: 1,
	});
	expect(first.actions).toHaveLength(2);
	expect(undoDraft(first)).toEqual(plan);
	const next = recordDraft(prepareDraftTurn(first), {
		team: 14,
		slot: 'first',
		alliance: 2,
	});
	expect(undoDraft(next)).toEqual(first);
});

it('optionally adds a third round in forward alliance order and preserves it on reload', () => {
	let plan: DraftPlan = {
		...newDraft(
			[11, 12, 13, 14, 15, 16, 17, 18],
			[11, 12, 13, 14, 15, 16, 17, 18],
		),
		allianceCount: 2,
		fourTeamAlliances: true,
	};
	const picks = [
		[1, 'first', 12],
		[2, 'first', 14],
		[2, 'second', 15],
		[1, 'second', 16],
		[1, 'third', 17],
		[2, 'third', 18],
	] as const;
	for (const [alliance, slot, team] of picks) {
		expect(draftTurn(prepareDraftTurn(plan))).toMatchObject({ alliance, slot });
		plan = recordDraft(prepareDraftTurn(plan), { alliance, slot, team });
	}
	expect(draftTurn(plan)).toBeNull();
	expect(draftAlliances(plan)).toEqual([
		{ alliance: 1, captain: 11, first: 12, second: 16, third: 17 },
		{ alliance: 2, captain: 13, first: 14, second: 15, third: 18 },
	]);
	expect(parseDraft(plan, [], undefined).actions).toEqual(plan.actions);
	expect(parseDraft(plan, [], undefined).fourTeamAlliances).toBe(true);
	expect(draftTurn(undoDraft(plan))).toMatchObject({
		alliance: 2,
		slot: 'third',
	});
	expect(
		recordDraft(undoDraft(plan), {
			alliance: 2,
			slot: 'skip-third',
		}).actions.at(-1),
	).toEqual({ alliance: 2, slot: 'skip-third' });
	expect(
		canRecord(
			{ ...undoDraft(plan), fourTeamAlliances: false },
			{ alliance: 2, slot: 'third', team: 18 },
		),
	).toBe(false);
});
