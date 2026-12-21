import { ScoutingAllianceAction } from "@lovat/contracts";
import { Value } from "@sinclair/typebox/value";
import { HttpError } from "../errors.js";
import {
  Reply,
  team,
  user,
  writable,
  type Context,
  type ServiceRouter,
} from "../http/router.js";
import { representation } from "../v2/platform/http.js";
import { AppProblem, fail } from "../v2/platform/problem.js";
import type { Transaction } from "../v2/platform/database.js";
import { legacyTournamentKey } from "../v2/modules/scouting/alliances/scope.js";
import { scoutingAlliance } from "../v2/modules/scouting/alliances/service.js";

async function authorize(tx: Transaction, id: string, number: number) {
  // Recheck the persisted lead while holding the user row, rather than trusting an old JWT claim.
  const [current] = await tx.$queryRaw<
    { teamNumber: number | null; role: string }[]
  >`
    SELECT "teamNumber", "role"::text AS role FROM "User" WHERE id = ${id} FOR SHARE
  `;
  if (
    !current ||
    current.teamNumber !== number ||
    current.role !== "SCOUTING_LEAD"
  )
    fail(403, "permission_denied", "A scouting lead is required.");
}

const run = (write: boolean) => async (ctx: Context) => {
  writable(ctx);
  const tournamentKey = ctx.query.tournamentKey;
  if (!legacyTournamentKey.test(tournamentKey ?? ""))
    throw new HttpError(
      400,
      "INVALID_REQUEST",
      "Supply a valid tournament key.",
    );
  const identity = user(ctx);
  const number = team(ctx);
  const key = ctx.headers["idempotency-key"];
  const action = ctx.body;
  if (write && !Value.Check(ScoutingAllianceAction, action))
    throw new HttpError(
      400,
      "INVALID_REQUEST",
      "Invalid scouting alliance action.",
    );
  if (Array.isArray(key))
    throw new HttpError(400, "INVALID_REQUEST", "Invalid idempotency key.");
  try {
    const result = await scoutingAlliance(
      ctx.db,
      tournamentKey,
      number,
      (tx) => authorize(tx, identity.id, number),
      write && Value.Check(ScoutingAllianceAction, action)
        ? {
            action,
            receipt: {
              principalId: identity.id,
              workspaceId: String(number),
              operationId: "v1.scouting.alliance.update",
              key: key ?? crypto.randomUUID(),
            },
          }
        : undefined,
    );
    return new Reply(
      representation(result.data, new Date().toISOString()),
      200,
      {
        "Cache-Control": "private, no-store",
        ...(result.replayed && { "Idempotency-Replayed": "true" }),
      },
    );
  } catch (error) {
    if (error instanceof AppProblem)
      throw new HttpError(error.status, error.code.toUpperCase(), error.detail);
    throw error;
  }
};

export function registerScoutingAlliances(router: ServiceRouter) {
  // Compatibility transport for the Dashboard clients that have not moved to v2 sessions.
  router.add("GET", "/v1/manager/scoutingalliance", "lead", run(false));
  router.add("POST", "/v1/manager/scoutingalliance", "lead", run(true));
}
