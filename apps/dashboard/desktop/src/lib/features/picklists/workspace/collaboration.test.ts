import { describe, expect, it } from 'vitest';
import {
	activeLease,
	mergeDraftOrder,
	moveOrder,
	newWorkspace,
} from './collaboration.ts';
describe('picklist workspace order', () => {
	it('keeps every event team and ignores teams from a different event', () => {
		const d = newWorkspace(
			'2026test',
			'list',
			'First pick',
			[4, 2, 9],
			[1, 2, 3, 4],
			crypto.randomUUID(),
		);
		expect(d.teams).toEqual([4, 2, 1, 3]);
		expect(mergeDraftOrder([3, 9, 1], d.teams)).toEqual([3, 1, 4, 2]);
		expect(moveOrder(d.teams, 4, 1)).toEqual([2, 1, 4, 3]);
		expect(moveOrder(d.teams, 9, 2)).toEqual(d.teams);
	});
	it('expires a note lease instead of displaying a phantom editor', () => {
		const d = newWorkspace(
			'2026test',
			'list',
			'First pick',
			[1],
			[1],
			crypto.randomUUID(),
		);
		const cell = '1:' + d.noteColumns[0].id;
		d.leases[cell] = {
			clientId: d.clientId,
			actor: 'a',
			editor: 'Scout',
			expiresAt: 10,
		};
		expect(activeLease(d, cell, 9)?.editor).toBe('Scout');
		expect(activeLease(d, cell, 10)).toBeUndefined();
	});
});
