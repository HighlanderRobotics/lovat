import { z } from "zod";
import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import {
  privateForecastHistorySchema,
  privateForecastRequestSchema,
  privateForecastSnapshotSchema,
} from "../forecast.js";

export function registerForecastHistoryPaths(registry: OpenAPIRegistry) {
  const path = "/v1/manager/forecast-history/{event}";
  const params = z.object({ event: z.string() });
  registry.registerPath({
    method: "get",
    path,
    tags: ["Analysis"],
    summary: "List own-team immutable forecast history",
    request: { params },
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Forecast snapshots and verified official evaluations",
        content: {
          "application/json": { schema: privateForecastHistorySchema },
        },
      },
      403: {
        description: "Verified authorized Dashboard team/session required",
      },
    },
  });
  registry.registerPath({
    method: "post",
    path,
    tags: ["Analysis"],
    summary: "Capture first pre-match own-team scouting estimate",
    request: {
      params,
      body: {
        required: true,
        content: {
          "application/json": { schema: privateForecastRequestSchema },
        },
      },
    },
    security: [{ bearerAuth: [] }],
    responses: {
      201: {
        description: "Saved forecast",
        content: {
          "application/json": { schema: privateForecastSnapshotSchema },
        },
      },
      200: {
        description: "Existing immutable forecast",
        content: {
          "application/json": { schema: privateForecastSnapshotSchema },
        },
      },
      409: { description: "Not a confirmed future match" },
      422: { description: "Insufficient own-team observations" },
    },
  });
}
