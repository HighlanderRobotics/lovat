import { session, type RouteBinding } from "../../platform/routes.js";
import type { createMatchService } from "./service.js";

export function matchRoutes(
  service: ReturnType<typeof createMatchService>,
): RouteBinding[] {
  return [
    {
      operationId: "matches.reports",
      authentication: "session",
      validator: true,
      queries: [
        "participantId",
        "alliance",
        "hasNotes",
        "metricId",
        "cursor",
        "limit",
      ],
      repeatedQueries: { sourceWorkspaceIds: 50 },
      handle: (context) =>
        service.reports(session(context), {
          ...context.query,
          matchId: context.params.matchId,
          sourceWorkspaceIds: context.repeatedQuery?.sourceWorkspaceIds,
        }),
    },
  ];
}
