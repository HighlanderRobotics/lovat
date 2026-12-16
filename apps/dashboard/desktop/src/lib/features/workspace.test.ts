import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { FormsStore } from '#lib/features/forms/store.svelte.ts';
import { StrategyStore } from '#lib/features/strategy/store.svelte.ts';
import { AdministrationStore } from '#lib/features/administration/store.svelte.ts';
import { QuestionsStore } from '#lib/features/questions/store.svelte.ts';
import { createMockDataSource } from '#lib/data/mock/source.ts';
import {
	sampleQuestions,
	validateShifts,
	copy,
	type FormShift,
} from '#lib/features/forms/domain.ts';
import {
	validComposition,
	pointInField,
	competitionRanks,
} from '#lib/features/strategy/model.ts';
import {
	csvCell,
	loadDraft,
	saveDraft,
} from '#lib/shared/workspace/storage.ts';
import type { UserSummary } from '#lib/data/model.ts';
const admin: UserSummary = {
	name: 'Admin',
	email: 'admin@example.test',
	team: 8033,
	teamName: 'Team',
	role: 'admin',
};
beforeEach(() => {
	const values = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => values.set(key, value),
	});
});
afterEach(() => vi.unstubAllGlobals());
async function forms() {
	const store = new FormsStore();
	await store.load(createMockDataSource(), admin);
	store.openDefinition(store.definitions[0].id);
	return store;
}
describe('form lifecycle and historical responses', () => {
	it('preserves historical question configuration when an active question changes type', async () => {
		const store = await forms();
		const historical = copy(store.current!.responses[0]);
		const questions = copy(store.current!.questions);
		questions[0] = { ...questions[0], kind: 'Short Answer Text' };
		const original = questions[0].id;
		store.commitQuestions(questions);
		expect(store.current!.questions[0].id).not.toBe(original);
		expect(store.current!.responses[0]).toEqual(historical);
		expect(store.current!.version).toBe(2);
	});
	it('copies definition identities without copying observations or assignments', async () => {
		const store = await forms();
		const original = copy(store.current!);
		store.saveAssignments({ '8033': ['Scout'] });
		const duplicate = store.duplicate();
		expect(duplicate.responses).toEqual([]);
		expect(duplicate.assignments).toEqual({});
		expect(duplicate.acceptResponses).toBe(false);
		expect(duplicate.questions[0].id).not.toBe(original.questions[0].id);
		duplicate.questions[0].title = 'Independent';
		expect(
			store.definitions.find((f) => f.id === original.id)!.questions[0].title,
		).toBe(original.questions[0].title);
	});
	it('protects the last published question and rechecks a demoted role', async () => {
		const store = await forms();
		expect(() => store.commitQuestions([])).toThrow('at least one');
		store.canManage = () => false;
		expect(() => store.remove()).toThrow('Admin');
		expect(() => store.saveShifts([])).toThrow('Admin');
		expect(() => store.voidResponse(store.current!.responses[0].id)).toThrow(
			'Admin',
		);
	});
	it('creates all three target kinds as independent drafts', async () => {
		const store = await forms();
		for (const target of ['team', 'match', 'alliance'] as const) {
			store.draft = { name: target, target, source: 'own', templateId: null };
			const created = store.createDefinition('Admin', true);
			expect(created.target).toBe(target);
			expect(created.questions).toEqual([]);
			expect(created.committed).toBe(false);
			expect(() => store.updateSettings(target, '', true)).toThrow(
				'Add a question',
			);
		}
	});
	it('keeps a question in position when editing and never collides after reload', () => {
		const store = new QuestionsStore();
		store.savedQuestions = sampleQuestions();
		store.editQuestion('electrical');
		store.draft.title = 'Edited';
		store.saveDraft();
		expect(store.savedQuestions[0].title).toBe('Edited');
		store.startQuestion();
		store.saveDraft();
		expect(new Set(store.savedQuestions.map((q) => q.id)).size).toBe(6);
	});
});
describe('atomic shift validation', () => {
	const shift = (
		start: number,
		end: number,
		slots: Record<string, string[]> = {},
	): FormShift => ({
		id: String(start),
		name: 'Shift',
		level: 'qualification',
		start,
		end,
		slots,
	});
	it('rejects inclusive boundary collisions and duplicate station ownership', () => {
		expect(validateShifts([shift(1, 10), shift(10, 20)], 'match')).toMatch(
			'overlap',
		);
		expect(
			validateShifts([shift(1, 10, { R1: ['scout'], B1: ['scout'] })], 'match'),
		).toMatch('two stations');
		expect(
			validateShifts(
				[shift(1, 10, { red: ['scout'], blue: ['scout'] })],
				'alliance',
			),
		).toMatch('two stations');
	});
	it('accepts adjacent ranges and distinct levels and rejects invalid geometry', () => {
		expect(validateShifts([shift(1, 10), shift(11, 20)], 'match')).toBeNull();
		expect(
			validateShifts(
				[shift(1, 10), { ...shift(1, 10), level: 'elimination' }],
				'match',
			),
		).toBeNull();
		for (const start of [0, NaN, 1.5])
			expect(validateShifts([shift(start, 10)], 'match')).toMatch('range');
	});
});
describe('strategy drafts and composition', () => {
	it('requires unique positive integer participants before forecasting', () => {
		expect(validComposition([1, 2, 3, null, null, null], 6)).toMatch(
			'all participants',
		);
		expect(validComposition([1, 1, 3], 3)).toMatch('one station');
		expect(validComposition([1, -2, 3], 3)).toMatch('valid');
		expect(validComposition([1, 2, 3], 3)).toBeNull();
	});
	it('normalizes and clamps field positions independently of viewport size', () => {
		expect(pointInField(150, 250, 50, 50, 200, 400)).toEqual([0.5, 0.5]);
		expect(pointInField(-100, 999, 50, 50, 200, 400)).toEqual([0, 1]);
	});
	it('uses competition ranks for tied scores', () => {
		expect(competitionRanks([5, 5, 3], (n) => n).map((n) => n.rank)).toEqual([
			1, 1, 3,
		]);
	});
	it('keeps phases separate and denies late writes after demotion', () => {
		const store = new StrategyStore();
		store.canEdit = () => true;
		store.load('mock', admin, 'event');
		store.openMatch('event', {
			key: 'opaque-match',
			label: 'Q1',
			number: 1,
			red: [1, 2, 3],
			blue: [4, 5, 6],
			startTime: null,
		});
		store.saveBoard([
			{
				id: 'stroke',
				color: '#fff',
				width: 3,
				points: [
					[0, 0],
					[1, 1],
				],
			},
		]);
		store.phase = 'teleop';
		expect(store.plan!.boards.teleop).toEqual([]);
		store.saveMarkers([{ team: 1, x: 0.2, y: 0.4 }]);
		expect(store.plan!.markers!.teleop![0].x).toBe(0.2);
		expect(() => store.saveMarkers([{ team: 99, x: 0.2, y: 0.4 }])).toThrow(
			'Invalid',
		);
		store.canEdit = () => false;
		expect(() => store.saveNote('1', 'secret')).toThrow('Read-only');
		expect(() => store.saveBoard([])).toThrow('Read-only');
	});
	it('starts a blank Quick Whiteboard each time and never stores it as a plan', () => {
		const store = new StrategyStore();
		store.canEdit = () => true;
		store.load('mock', admin, 'event');
		const first = store.quick();
		store.saveBoard([
			{ id: 'stroke', color: '#fff', width: 3, points: [[0, 0]] },
		]);
		expect(store.plan?.boards.auto).toHaveLength(1);
		expect(store.plans).toHaveLength(0);
		expect(store.quick().id).not.toBe(first.id);
		expect(store.plan?.boards.auto).toEqual([]);
	});
});
describe('administration boundaries and durable storage', () => {
	it('does not persist one-time key secrets and enforces Member mutation denial', async () => {
		let user = { ...admin };
		const store = new AdministrationStore(createMockDataSource(), () => user);
		await store.load();
		const secret = await store.createKey('Integration');
		expect(secret).toBeTruthy();
		expect(JSON.stringify(store.keys)).not.toContain(secret);
		user.role = 'member';
		await expect(store.createKey('Denied')).rejects.toThrow('Admin');
		await expect(store.revokeKeys(store.keys.map((k) => k.id))).rejects.toThrow(
			'Admin',
		);
	});
	it('requires another Admin before removing the last local Admin', async () => {
		const store = new AdministrationStore(createMockDataSource(), () => admin);
		await store.load();
		store.members = store.members.filter((m) => m.self);
		await expect(store.removeSelf()).rejects.toThrow('another Admin');
	});
	it('never changes canonical source modes as a side effect of persistence', async () => {
		const store = new AdministrationStore(createMockDataSource(), () => admin);
		await store.load();
		const rules = {
			teamSourceRule: { mode: 'EXCLUDE' as const, items: [254] },
			tournamentSourceRule: { mode: 'INCLUDE' as const, items: [] },
		};
		await store.applySources(rules, 'team');
		expect(store.rules).toEqual(rules);
	});
	it('isolates drafts by account and returns a usable warning when storage is unavailable', () => {
		saveDraft('first', 'feature', { title: 'One' });
		expect(loadDraft('second', 'feature', null)).toBeNull();
		expect(loadDraft('first', 'feature', null)).toEqual({ title: 'One' });
		vi.stubGlobal('localStorage', {
			getItem: () => '{broken',
			setItem: () => {
				throw new Error('Quota');
			},
		});
		expect(loadDraft('first', 'feature', 'fallback')).toBe('fallback');
		expect(saveDraft('first', 'feature', 'value')).toMatch('session');
	});
	it('exports distinct report, team and team-match grains without invented scores', async () => {
		const store = new AdministrationStore(createMockDataSource(), () => admin);
		await store.load();
		const byReport = await store.exportData('2026casnf', 'report', []);
		const byMatch = await store.exportData('2026casnf', 'team-match', []);
		const byTeam = await store.exportData('2026casnf', 'team', [
			{ team: 8033, name: 'Team', rank: 1 },
		]);
		expect(byReport.split('\r\n')[0]).toContain('Report ID');
		expect(byMatch.split('\r\n')[0]).toContain('Average score');
		expect(byMatch).not.toContain('Official rank');
		expect(byTeam.split('\r\n')[0]).toContain('Official rank');
	});

	it('escapes CSV formulas, quotes, commas and line breaks', () => {
		expect(csvCell('=SUM(A1)')).toBe('"\'=SUM(A1)"');
		expect(csvCell('a,"b"\nc')).toBe('"a,""b""\nc"');
	});
});
