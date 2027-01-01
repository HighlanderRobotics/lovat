import { describe, expect, it } from 'vitest';
import type { ReportReviewSnapshot } from '@lovat/contracts';
import {
	availableEvents,
	displayReviewValue,
	originalValue,
	reviewCommand,
} from './model.ts';
const snapshot: ReportReviewSnapshot = {
	reportId: 'r',
	revision: 'new',
	sourceTeam: 8033,
	observedAt: '2026-03-01T00:00:00Z',
	submittedAt: null,
	reliability: 'UNVERIFIED',
	flagCount: 2,
	raw: {
		notes: 'under_score',
		robotIssue: null,
		autoClimb: 'NOT_ATTEMPTED',
		endgameClimb: 'FAILED',
	},
	events: [
		{
			id: 'captured',
			action: 'STOP_SCORING',
			position: 'HUB',
			timeSeconds: 12.4,
			quantity: 20,
		},
		{
			id: 'start',
			action: 'START_MATCH',
			position: 'NONE',
			timeSeconds: 0,
			quantity: null,
		},
	],
	eventsOmitted: false,
	history: [],
	nextSkip: null,
};
describe('audited review command', () => {
	it('requires a reason and preserves original text exactly', () => {
		expect(
			reviewCommand(snapshot, 'notes', '', 'replacement', '  ', ''),
		).toBeNull();
		expect(originalValue(snapshot, 'notes', '')).toBe('under_score');
		expect(displayReviewValue('notes', 'under_score')).toBe('under_score');
		expect(
			reviewCommand(
				snapshot,
				'notes',
				'',
				'new note',
				' Replay evidence ',
				' Q1 ',
			),
		).toEqual({
			field: 'notes',
			value: 'new note',
			reason: 'Replay evidence',
			evidence: 'Q1',
		});
	});
	it('permits only valid captured event identities and finite compatible values', () => {
		expect(
			availableEvents(snapshot, 'eventQuantity').map((row) => row.id),
		).toEqual(['captured']);
		expect(
			reviewCommand(snapshot, 'eventQuantity', 'start', 1, 'reason', ''),
		).toBeNull();
		expect(
			reviewCommand(snapshot, 'eventQuantity', 'other', 1, 'reason', ''),
		).toBeNull();
		expect(
			reviewCommand(snapshot, 'eventQuantity', 'captured', 1.5, 'reason', ''),
		).toBeNull();
		expect(
			reviewCommand(snapshot, 'eventTime', 'captured', NaN, 'reason', ''),
		).toBeNull();
		expect(
			reviewCommand(snapshot, 'eventQuantity', 'captured', 0, 'reason', ''),
		).toMatchObject({ value: 0, eventId: 'captured' });
		expect(originalValue(snapshot, 'eventTime', 'captured')).toBe(12.4);
		expect(originalValue(snapshot, 'eventQuantity', 'other')).toBeNull();
	});
	it('has an explicit disposition, not a reliability score', () => {
		expect(
			reviewCommand(snapshot, 'disposition', '', 'verified', 'reason', ''),
		).toBeNull();
		expect(
			reviewCommand(snapshot, 'disposition', '', 'needs_rescout', 'reason', ''),
		).toMatchObject({ value: 'needs_rescout' });
	});
});
