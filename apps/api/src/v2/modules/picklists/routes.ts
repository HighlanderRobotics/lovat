import type { OperationInput } from "@lovat/contracts";
import { fail } from "../../platform/problem.js";
import { session, type RouteBinding } from "../../platform/routes.js";
import type { createPicklistService } from "./service.js";

export function picklistRoutes(
  service: ReturnType<typeof createPicklistService>,
): RouteBinding[] {
  return [
    {
      operationId: "picklists.preview",
      authentication: "session",
      maxBodyBytes: 64 * 1024,
      handle: (context) =>
        service.preview(
          session(context),
          context.input as OperationInput<"picklists.preview">,
          context.request.signal,
        ),
    },

    {
      operationId: "picklists.catalog",
      authentication: "session",
      validator: true,
      queries: ["season", "eventId"],
      repeatedQueries: { eventIds: 20, sourceWorkspaceIds: 50 },
      handle(context) {
        const { season, eventId } = context.query;
        if (!season || !eventId || eventId.length > 128)
          fail(400, "invalid_query");
        return service.catalog(
          session(context),
          {
            season,
            eventId,
            eventIds: context.repeatedQuery?.eventIds,
            sourceWorkspaceIds: context.repeatedQuery?.sourceWorkspaceIds,
          },
          context.request.signal,
        );
      },
    },
  ];
}
