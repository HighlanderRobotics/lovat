import { describe, expect, it } from 'vitest';
import { acknowledgeWrite, prepareWrite } from './draft-sync.ts';
import {
	canRecord,
	draftAlliances,
	draftStatus,
	draftTurn,
	newDraft,
	parseDraft,
	recordDraft,
	undoDraft,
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
		plan = recordDraft(plan, { team: 12, slot: 'captain', alliance: 2 });
		plan = recordDraft(plan, { slot: 'skip-first', alliance: 1 });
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
