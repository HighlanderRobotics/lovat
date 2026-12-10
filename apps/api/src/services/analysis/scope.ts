import type { AccessScope } from "../../auth.js";
import type { AnalysisSources } from "@lovat/api";

type SourceRule<T> = { mode: "INCLUDE" | "EXCLUDE"; items: T[] };

export function intersectSources<T>(
  authorized: SourceRule<T>,
  requested: SourceRule<T>,
): SourceRule<T> {
  if (authorized.mode === "EXCLUDE" && requested.mode === "EXCLUDE") {
    return {
      mode: "EXCLUDE",
      items: [...new Set([...authorized.items, ...requested.items])],
    };
  }

  const included = authorized.mode === "INCLUDE" ? authorized : requested;
  const other = included === authorized ? requested : authorized;
  const items = new Set(other.items);

  return {
    mode: "INCLUDE",
    items: [...new Set(included.items)].filter((item) =>
      other.mode === "INCLUDE" ? items.has(item) : !items.has(item),
    ),
  };
}

export function restrictToTournament(
  scope: AccessScope,
  event: string,
): AccessScope {
  return selectAnalysisSources(scope, { tournamentKeys: [event] });
}

export function selectAnalysisSources(
  scope: AccessScope,
  selection?: AnalysisSources,
): AccessScope {
  if (!selection) return scope;
  return {
    ...scope,
    sources: {
      teams:
        selection.teamNumbers === undefined
          ? scope.sources.teams
          : intersectSources(scope.sources.teams, {
              mode: "INCLUDE",
              items: selection.teamNumbers,
            }),
      tournaments:
        selection.tournamentKeys === undefined
          ? scope.sources.tournaments
          : intersectSources(scope.sources.tournaments, {
              mode: "INCLUDE",
              items: selection.tournamentKeys,
            }),
    },
  };
}
