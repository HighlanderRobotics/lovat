import { z } from "zod";
import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import {
  kindSchema,
  resourceSchemas,
  picklistAccessLevel,
  partnerMergeApprovalSchema,
  partnerMergeProposalSchema,
} from "../dashboard.js";

const resourceValue = z.union([
  resourceSchemas.forms,
  resourceSchemas.templates,
  resourceSchemas.strategies,
  resourceSchemas["post-match"],
  resourceSchemas["live-drafts"],
  resourceSchemas["watch-groups"],
  resourceSchemas["match-briefs"],
  resourceSchemas["picklist-workspaces"],
]);
const record = z.object({
  id: z.string(),
  revision: z.string(),
  value: resourceValue,
  deleted: z.boolean(),
  access: picklistAccessLevel.optional(),
  canShare: z.boolean().optional(),
});
const genericParams = z.object({
  kind: kindSchema,
  id: z.string().min(1).max(128),
});
const adminErrors = {
  400: { description: "Invalid payload or event association" },
  401: { description: "Authentication required" },
  403: {
    description:
      "Dashboard JWT, verified team, and scouting-lead role required",
  },
  404: { description: "Resource not found or access denied" },
  409: { description: "Conflicting or previously processed request" },
  412: { description: "Revision changed; refresh before retrying" },
};
const conditionalHeaders = z.object({
  "If-Match": z
    .string()
    .describe("Quoted current revision, or '\"new\"' for first creation"),
  "Idempotency-Key": z
    .string()
    .uuid()
    .describe("Stable UUID for retries of the identical command"),
});
const proposalReceipt = z.object({
  id: z.string().uuid(),
  revision: z.string(),
});
export function registerStrategyCollaborationPaths(registry: OpenAPIRegistry) {
  const path = "/v1/manager/workspace/{kind}/{id}";
  const security = [{ bearerAuth: [] }];
  const tags = ["Manager - Workspace"];
  registry.registerPath({
    method: "get",
    path: "/v1/manager/workspace/{kind}",
    tags,
    summary: "List shared workspace resources",
    description:
      "Lists the authenticated team's resources. Live drafts, watch groups and match briefs must be read by their event-specific identifier instead.",
    request: {
      params: z.object({ kind: kindSchema }),
      query: z.object({
        skip: z.number().int().min(0).optional(),
        eventId: z.string().optional(),
      }),
    },
    responses: {
      200: {
        description: "Page of resource records",
        content: {
          "application/json": {
            schema: z.object({
              items: z.array(record),
              nextSkip: z.number().int().nullable(),
            }),
          },
        },
      },
      401: { description: "Authentication required" },
      403: { description: "Verified team required" },
      404: { description: "Read strategy resources by identifier" },
    },
    security,
  });
  registry.registerPath({
    method: "get",
    path,
    tags,
    summary: "Read a workspace item by its identity",
    description:
      "Live drafts and watch groups are keyed by the legacy tournament key. Match briefs use tournamentKey:matchKey. These three strategy kinds require a Dashboard JWT and current event registration. Only the authenticated team's data is returned. Picklist workspace reads and history require current view or edit permission.",
    request: { params: genericParams },
    responses: {
      200: {
        description: "Resource record; ETag carries the revision",
        content: { "application/json": { schema: record } },
      },
      401: { description: "Authentication required" },
      403: { description: "Verified team or event membership required" },
      404: { description: "Item not found" },
    },
    security,
  });
  registry.registerPath({
    method: "put",
    path,
    tags,
    summary: "Create or update a workspace item conditionally",
    description:
      "Requires a scouting lead, or an explicitly authorized picklist editor. Only the picklist owner may update sharing permissions. Match the record revision with If-Match; use the exact same idempotency UUID and payload when retrying a command. Live draft mutations are team/event-wide; watch groups and match briefs are expressly published snapshots. Event roster and alliance membership are validated on write.",
    request: {
      params: genericParams,
      headers: conditionalHeaders,
      body: { content: { "application/json": { schema: resourceValue } } },
    },
    responses: {
      200: {
        description: "Saved item",
        content: { "application/json": { schema: record } },
      },
      ...adminErrors,
      428: { description: "Conditional revision required" },
    },
    security,
  });
  registry.registerPath({
    method: "delete",
    path,
    tags,
    summary: "Delete a supported workspace resource conditionally",
    description:
      "Forms, templates and strategy plans support deletion. Post-match definitions and live collaboration resources must be reset or republished instead.",
    request: { params: genericParams, headers: conditionalHeaders },
    responses: {
      200: {
        description: "Deleted item",
        content: { "application/json": { schema: record } },
      },
      ...adminErrors,
      428: { description: "Conditional revision required" },
    },
    security,
  });
  const historyPath = "/v1/manager/workspace/picklist-workspaces/{id}/history";
  registry.registerPath({
    method: "get",
    path: historyPath,
    tags,
    security,
    summary: "Read recent picklist workspace revisions",
    request: { params: z.object({ id: z.string().min(1).max(128) }) },
    responses: {
      200: {
        description: "Recent edit revisions",
        content: {
          "application/json": {
            schema: z.object({
              items: z.array(
                z.object({ revision: z.string(), createdAt: z.string() }),
              ),
            }),
          },
        },
      },
      ...adminErrors,
    },
  });
  registry.registerPath({
    method: "get",
    path: historyPath + "/{revision}",
    tags,
    security,
    summary: "Read an authorized picklist snapshot for restoration",
    request: {
      params: z.object({
        id: z.string().min(1).max(128),
        revision: z.string().uuid(),
      }),
    },
    responses: {
      200: {
        description: "Historical snapshot",
        content: {
          "application/json": {
            schema: resourceSchemas["picklist-workspaces"],
          },
        },
      },
      ...adminErrors,
    },
  });
  const merge = "/v1/manager/picklist-merges";
  const mergeTags = ["Manager - Picklist merge"];
  registry.registerPath({
    method: "get",
    path: merge,
    tags: mergeTags,
    summary: "Discover rank-merge partners and proposals at an event",
    description:
      "Requires a verified Dashboard scouting lead and accepted scouting-alliance membership. Returns proposal metadata and the explicitly shared sender rank order only for the sender and intended recipient. No scouting reports, private notes, recipient rankings, or weights are returned.",
    request: { query: z.object({ eventId: z.string().min(1).max(128) }) },
    responses: {
      200: {
        description: "Permitted partners and proposal metadata",
        content: {
          "application/json": {
            schema: z.object({
              partners: z.array(z.number().int().positive()),
              proposals: z.array(
                z.object({
                  id: z.string().uuid(),
                  senderTeam: z.number().int().positive(),
                  recipientTeam: z.number().int().positive(),
                  name: z.string(),
                  revision: z.string(),
                  teamCount: z.number().int().positive(),
                  teams: z.array(z.number().int().positive()),
                  accepted: z.boolean(),
                }),
              ),
            }),
          },
        },
      },
      ...adminErrors,
    },
    security,
  });
  registry.registerPath({
    method: "put",
    path: merge + "/{id}",
    tags: mergeTags,
    summary: "Authorize a partner rank-order merge proposal",
    description:
      "Sends one immutable ranking snapshot to one current scouting-alliance partner at the same tournament. Only ordered team numbers and the label may be included. The proposal UUID is its retry identity.",
    request: {
      params: z.object({ id: z.string().uuid() }),
      body: {
        content: { "application/json": { schema: partnerMergeProposalSchema } },
      },
    },
    responses: {
      200: {
        description: "Proposal recorded",
        content: { "application/json": { schema: proposalReceipt } },
      },
      ...adminErrors,
    },
    security,
  });
  registry.registerPath({
    method: "put",
    path: merge + "/from/{sender}/{id}/accept",
    tags: mergeTags,
    summary:
      "Approve a received rank-order merge and create an independent picklist",
    description:
      "The intended recipient's scouting lead explicitly approves with their own ranking and the observed proposal revision. Membership and roster are checked transactionally. Creates a new recipient-owned mutable picklist once; neither original picklist changes. The sender receives no recipient ranks.",
    request: {
      params: z.object({
        sender: z.coerce.number().int().positive(),
        id: z.string().uuid(),
      }),
      body: {
        content: { "application/json": { schema: partnerMergeApprovalSchema } },
      },
    },
    responses: {
      200: {
        description: "New recipient-owned picklist identity",
        content: {
          "application/json": { schema: z.object({ id: z.string() }) },
        },
      },
      ...adminErrors,
    },
    security,
  });
}
