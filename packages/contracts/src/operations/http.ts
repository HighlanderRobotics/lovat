import { Type, type TSchema } from "@sinclair/typebox";
import { Id } from "../schemas/common.js";

export type QueryParameter = {
  name: string;
  schema: TSchema;
  required?: boolean;
};

export type OperationHttp = {
  authentication?: "anonymous" | "proof" | "session";
  idempotency?: boolean;
  ifMatch?: boolean;
  conditional?: boolean;
  minimumRevision?: boolean;
  query?: readonly QueryParameter[];
};

export type OperationDefinition = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: `/v2/app/${string}`;
  input?: TSchema;
  output: TSchema;
  statuses: readonly number[];
  http?: OperationHttp;
};

export const parameter = (
  name: string,
  schema: TSchema,
  required = false,
): QueryParameter => ({ name, schema, ...(required && { required }) });

export const pagination = (max = 100, defaultLimit = 50) =>
  [
    parameter("cursor", Type.String()),
    parameter(
      "limit",
      Type.Integer({ minimum: 1, maximum: max, default: defaultLimit }),
    ),
  ] as const;

export const searchQuery = (required = false) =>
  parameter("q", Type.String({ maxLength: 80 }), required);

export const seasonQuery = (required = false) =>
  parameter("season", Type.Integer({ minimum: 1992, maximum: 2200 }), required);

export const sourceWorkspacesQuery = parameter(
  "sourceWorkspaceIds",
  Type.Array(Id, { minItems: 1, maxItems: 50, uniqueItems: true }),
);
