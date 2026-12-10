import { describe, expect, it } from 'vitest';
import { rememberPitPreview, takePitPreview } from './pitPreviewReturn.ts';

const origin = 'https://lovat-dashboard-staging.up.railway.app';
const target =
	'/dashboard/team-lookup?team=8033&workspaceForm=staging-demo-pit-scouting';
const memory = () => {
	const values = new Map<string, string>();
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => values.set(key, value),
		removeItem: (key: string) => values.delete(key),
	};
};

describe('staging pit preview sign-in return', () => {
	it('returns once to the known path and drops unrelated query parameters', () => {
		const store = memory();
		rememberPitPreview(
			new URL(origin + target + '&next=https://example.com'),
			store,
			100,
		);
		expect(takePitPreview(origin, store, 101)).toBe(target);
		expect(takePitPreview(origin, store, 102)).toBeUndefined();
	});

	it('preserves the viewed team without changing the workspace access check', () => {
		const store = memory();
		const otherTeam = target.replace('8033', '114');
		rememberPitPreview(new URL(origin + otherTeam), store, 100);
		expect(takePitPreview(origin, store, 101)).toBe(otherTeam);
	});

	it('ignores other origins, malformed teams, paths, and expired links', () => {
		const store = memory();
		for (const url of [
			'https://dashboard.lovat.app' + target,
			origin + target.replace('8033', '8033bad'),
			origin + target.replace('/dashboard', ''),
		]) {
			rememberPitPreview(new URL(url), store, 100);
			expect(takePitPreview(origin, store, 101)).toBeUndefined();
		}
		rememberPitPreview(new URL(origin + target), store, 100);
		expect(
			takePitPreview('https://dashboard.lovat.app', store, 101),
		).toBeUndefined();
		expect(takePitPreview(origin, store, 1_000_000)).toBeUndefined();
	});
});
