import type { OperationDefinition } from "./http.js";
import { seasonQuery } from "./http.js";
import { Workspace } from "../schemas/workspace.js";

export const workspaceOperations = {
  "workspace.get": {
    method: "GET",
    path: "/v2/app/workspace",
    http: { query: [seasonQuery()] },
    output: Workspace,
    statuses: [200],
  },
} as const satisfies Record<string, OperationDefinition>;
