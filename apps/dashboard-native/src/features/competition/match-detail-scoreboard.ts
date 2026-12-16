import type { Match } from '../../lib/api.ts';
import snapshots from './data/official-qualification-scores.json' with { type: 'json' };

type Side = 'red' | 'blue';
export const rankingBonusNames = ['Energized', 'Supercharged', 'Traversal'] as const;
export const knownOfficialScore = (score: unknown) => typeof score === 'number' && Number.isFinite(score) && score >= 0 ? score : null;

export function officialScoreboard(match: Pick<Match, 'key' | 'number' | 'qualification' | 'phase' | 'scores'>) {
  const event = match.key.split('_')[0];
  // Same public qualification snapshots as Tauri, never used for an unfinished match.
  const stored = match.phase === 'Completed' && match.qualification
    ? (snapshots as Record<string, Record<string, number[]>>)[event]?.[match.number] : undefined;
  const red = knownOfficialScore(match.scores?.red?.score);
  const blue = knownOfficialScore(match.scores?.blue?.score);
  const snapshotMatches = stored && (red === null || red === stored[0]) && (blue === null || blue === stored[1]);
  const showBonuses = match.phase === 'Completed' && match.qualification && event.startsWith('2026');
  const describe = (side: Side, known: number | null, index: number) => {
    const flags = match.scores?.[side]?.rankingBonuses;
    const mask = snapshotMatches ? stored?.[index + 2] : undefined;
    const bonuses = !showBonuses ? null : flags?.length === 3 && flags.every(flag => typeof flag === 'boolean')
      ? flags : mask != null ? [1, 2, 4].map(bit => (mask & bit) !== 0) : null;
    return { score: known ?? (snapshotMatches ? knownOfficialScore(stored?.[index]) : null), bonuses };
  };
  const left = describe('red', red, 0);
  const right = describe('blue', blue, 1);
  const winner = match.phase === 'Completed' && left.score !== null && right.score !== null && left.score !== right.score
    ? left.score > right.score ? 'red' : 'blue' : null;
  return { red: left, blue: right, winner, showBonuses };
}

export function rankOutcome(side: Side, result: 'win' | 'tie' | 'loss') {
  return result === 'tie' ? 'tie' : result === 'win' ? side : side === 'red' ? 'blue' : 'red';
}
