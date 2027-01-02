import { expect, it } from 'vitest';
import {
	dedupeTournamentYear,
	formatTournamentLabel,
} from './tournamentLabels';
it('preserves exactly one season prefix for past events and cached values', () => {
	expect(formatTournamentLabel('2026 CalGames', 2026, 2027)).toBe(
		'2026 CalGames',
	);
	expect(formatTournamentLabel('CalGames', 2026, 2027)).toBe('2026 CalGames');
	expect(formatTournamentLabel('CalGames', 2026, 2026)).toBe('CalGames');
	expect(formatTournamentLabel('2026 2026 CalGames', 2026, 2027)).toBe(
		'2026 CalGames',
	);
	expect(dedupeTournamentYear('2026 2026 2026 CalGames')).toBe('2026 CalGames');
	expect(dedupeTournamentYear('2026 CalGames')).toBe('2026 CalGames');
});
