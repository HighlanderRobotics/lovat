import type { OperationInput } from "@lovat/contracts";
import type { Authorizer } from "../../../platform/authorization.js";
import type { Database } from "../../../platform/database.js";
import { requireAdmin } from "../../../platform/policy.js";
import { session, type RouteBinding } from "../../../platform/routes.js";
import type { PreferencesService } from "../../preferences/service.js";
import { scoutingAlliance } from "./service.js";

export function scoutingAllianceRoutes(
  db: Database,
  authorizer: Authorizer,
  preferences: PreferencesService,
): RouteBinding[] {
  return [
    {
      operationId: "scouting.alliance.get",
      authentication: "session",
      async handle(ctx) {
        const state = session(ctx);
        preferences.get(state);
        requireAdmin(state.role);
        return scoutingAlliance(
          db,
          ctx.params.eventId,
          state.workspace!.teamNumber,
          (tx) => authorizer.lockCurrent(tx, state),
        );
      },
    },
    {
      operationId: "scouting.alliance.update",
      authentication: "session",
      maxBodyBytes: 4096,
      async handle(ctx) {
        const state = session(ctx);
        preferences.get(state);
        requireAdmin(state.role);
        return scoutingAlliance(
          db,
          ctx.params.eventId,
          state.workspace!.teamNumber,
          (tx) => authorizer.lockCurrent(tx, state),
          {
            action: ctx.input as OperationInput<"scouting.alliance.update">,
            receipt: {
              principalId: state.identityId,
              workspaceId: state.workspace!.id,
              operationId: "scouting.alliance.update",
              key: ctx.key,
            },
          },
        );
      },
    },
  ];
}
