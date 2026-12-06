import type { AccessScope } from "../../auth.js";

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
  return {
    ...scope,
    sources: {
      ...scope.sources,
      tournaments: intersectSources(scope.sources.tournaments, {
        mode: "INCLUDE",
        items: [event],
      }),
    },
  };
}
