import { Type } from "@sinclair/typebox";
import type { OperationDefinition } from "./http.js";
import { parameter, pagination, searchQuery, seasonQuery } from "./http.js";
import {
  preferenceOptions,
  PreferencePatch,
  Preferences,
} from "../schemas/preferences.js";

export const preferencesOperations = {
  "preferences.get": {
    method: "GET",
    path: "/v2/app/preferences",
    http: { conditional: true, minimumRevision: true },
    output: Preferences,
    statuses: [200],
  },
  "preferences.update": {
    method: "PATCH",
    path: "/v2/app/preferences",
    http: { ifMatch: true },
    input: PreferencePatch,
    output: Preferences,
    statuses: [200],
  },
  "preferences.options": {
    method: "GET",
    path: "/v2/app/preferences/options",
    http: {
      query: [
        parameter(
          "kind",
          Type.String({
            enum: ["current_events", "source_teams", "source_tournaments"],
          }),
          true,
        ),
        seasonQuery(true),
        searchQuery(),
        ...pagination(50),
      ],
    },
    output: preferenceOptions,
    statuses: [200],
  },
} as const satisfies Record<string, OperationDefinition>;
