import type { TeamSourceRule, TournamentSourceRule } from "@lovat/contracts";
import {
  TeamSourceRule as TeamRuleSchema,
  TournamentSourceRule as TournamentRuleSchema,
} from "@lovat/contracts";
import { Value } from "@sinclair/typebox/value";
import { fail } from "./problem.js";

export function legacyRole(role: string): "admin" | "member" {
  if (role === "SCOUTING_LEAD") return "admin";
  if (role === "ANALYST") return "member";
  return fail(503, "authorization_state_unavailable");
}

export function capabilities(role: "admin" | "member" | null) {
  if (!role) return [];
  const read = [
    "teams:read",
    "events:read",
    "matches:read",
    "reports:read",
    "forms:read",
    "picklists:read",
    "strategy:read",
    "scouting:read",
    "reports:flag",
  ];
  return role === "member"
    ? read
    : [
        ...read,
        "forms:manage",
        "scouting:manage",
        "responses:manage",
        "reports:manage",
        "picklists:create",
        "picklists:manage",
        "picklists:share",
        "strategy:write",
        "exports:create",
        "workspace:manage",
        "members:manage",
        "api_keys:manage",
      ];
}

export function normalizeRules(team: unknown, tournament: unknown) {
  if (
    !Value.Check(TeamRuleSchema, team) ||
    !Value.Check(TournamentRuleSchema, tournament)
  )
    fail(503, "source_preferences_unavailable");
  return {
    teamSourceRule: {
      mode: team.mode,
      items: [...new Set(team.items)].sort((a, b) => a - b),
    } satisfies TeamSourceRule,
    tournamentSourceRule: {
      mode: tournament.mode,
      items: [...new Set(tournament.items)].sort((a, b) =>
        a < b ? -1 : a > b ? 1 : 0,
      ),
    } satisfies TournamentSourceRule,
  };
}

export function selectSources<T extends number | string>(
  authorized: readonly T[],
  rule: { mode: "INCLUDE" | "EXCLUDE"; items: readonly T[] },
): T[] {
  const selected = new Set(rule.items);
  return authorized.filter((item) =>
    rule.mode === "INCLUDE" ? selected.has(item) : !selected.has(item),
  );
}

export function requireAdmin(role: string | null) {
  if (role !== "admin") fail(403, "permission_denied");
}
