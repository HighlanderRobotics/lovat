import type { OperationInput } from "@lovat/contracts";
import {
  session,
  type RouteBinding,
  type RouteContext,
} from "../../platform/routes.js";
import type { createTeamService } from "./service.js";

const scopeQueries = ["season", "robotBuildId"];
const pageQueries = [...scopeQueries, "limit", "cursor"];
const scopeArrays = { eventIds: 20, sourceWorkspaceIds: 50 };

function selection(context: RouteContext) {
  return {
    ...context.query,
    teamId: context.params.teamId,
    eventIds: context.repeatedQuery?.eventIds,
    sourceWorkspaceIds: context.repeatedQuery?.sourceWorkspaceIds,
  };
}

export function teamRoutes(
  service: ReturnType<typeof createTeamService>,
): RouteBinding[] {
  return [
    {
      operationId: "team.overview",
      authentication: "session",
      validator: true,
      queries: scopeQueries,
      repeatedQueries: scopeArrays,
      handle: (context) =>
        service.metrics.overview(
          session(context),
          selection(context),
          context.request.signal,
        ),
    },

    {
      operationId: "team.breakdowns",
      authentication: "session",
      validator: true,
      queries: scopeQueries,
      repeatedQueries: scopeArrays,
      handle: (context) =>
        service.breakdowns.list(session(context), selection(context)),
    },
    {
      operationId: "team.breakdown.detail",
      authentication: "session",
      validator: true,
      queries: pageQueries,
      repeatedQueries: { ...scopeArrays, optionIds: 20 },
      handle: (context) =>
        service.breakdowns.detail(
          session(context),
          {
            ...selection(context),
            optionIds: context.repeatedQuery?.optionIds,
          },
          context.params.metricId,
        ),
    },

    {
      operationId: "team.matches",
      authentication: "session",
      validator: true,
      queries: [...pageQueries, "level"],
      repeatedQueries: scopeArrays,
      handle: (context) =>
        service.matches(session(context), selection(context)),
    },
    {
      operationId: "team.notes",
      authentication: "session",
      validator: true,
      queries: pageQueries,
      repeatedQueries: scopeArrays,
      handle: (context) => service.notes(session(context), selection(context)),
    },
    {
      operationId: "team.metrics",
      authentication: "session",
      validator: true,
      queries: scopeQueries,
      repeatedQueries: scopeArrays,
      handle: (context) =>
        service.metrics.grid(
          session(context),
          selection(context),
          context.request.signal,
        ),
    },
    {
      operationId: "team.metric.detail",
      authentication: "session",
      validator: true,
      queries: pageQueries,
      repeatedQueries: scopeArrays,
      handle: (context) =>
        service.metrics.detail(
          session(context),
          selection(context),
          context.request.signal,
          context.params.metricId,
        ),
    },
    {
      operationId: "team.favorite.get",
      authentication: "session",
      validator: true,
      handle: (context) =>
        service.favorites.get(session(context), context.params.teamId),
    },
    {
      operationId: "team.favorite.set",
      authentication: "session",
      validator: true,
      handle(context) {
        const { isFavorite } =
          context.input as OperationInput<"team.favorite.set">;
        return service.favorites.set(
          session(context),
          context.params.teamId,
          isFavorite,
          context.request.headers.get("if-match"),
          context.key,
        );
      },
    },
  ];
}
