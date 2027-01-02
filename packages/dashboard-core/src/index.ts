export function moveTeam(order: number[], source: number, position: number) {
  const from = order.indexOf(source);
  if (from < 0 || position < 0 || position >= order.length || from === position)
    return order;
  const next = order.slice();
  next.splice(from, 1);
  next.splice(position, 0, source);
  return next;
}

export function sameTeamOrder(
  first: readonly number[],
  second: readonly number[],
) {
  return (
    first === second ||
    (first.length === second.length &&
      first.every((number, index) => number === second[index]))
  );
}

export function moveTeamDraft(
  draft: number[] | undefined,
  baseline: number[],
  source: number,
  position: number,
) {
  const current = draft ?? baseline;
  const next = moveTeam(current, source, position);
  if (next === current) return draft;
  return sameTeamOrder(next, baseline) ? undefined : next;
}

export function rankTeams<T>(
  rows: readonly T[],
  team: (row: T) => number,
  score: (row: T) => number | null | undefined,
): T[] {
  const known = (row: T) => {
    const value = score(row);
    return typeof value === "number" && Number.isFinite(value)
      ? value
      : -Infinity;
  };
  return [...rows].sort((a, b) => known(b) - known(a) || team(a) - team(b));
}
export const knownOfficialScore = (score: unknown) =>
  typeof score === "number" && Number.isFinite(score) && score >= 0
    ? score
    : null;

export type TeamSwitchOption = {
  number: number;
  name: string;
  role: "SCOUTING_LEAD" | "ANALYST";
};

export function readTeamSwitchOptions(input: unknown): TeamSwitchOption[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const options = input.filter((row): row is TeamSwitchOption =>
    !!row && typeof row === "object" && (row.number === 8033 || row.number === 8433)
    && typeof row.name === "string" && ["SCOUTING_LEAD", "ANALYST"].includes(row.role));
  return options.length === 2 && new Set(options.map(row => row.number)).size === 2 ? options : undefined;
}

export * from "./login.js";
