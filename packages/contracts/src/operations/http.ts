import { Type, type TSchema } from "@sinclair/typebox";
import { Id } from "../schemas/common.js";

export type QueryParameter<
  Name extends string = string,
  Schema extends TSchema = TSchema,
> = {
  name: Name;
  schema: Schema;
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

export function parameter<Name extends string, Schema extends TSchema>(
  name: Name,
  schema: Schema,
  required: true,
): QueryParameter<Name, Schema> & { required: true };
export function parameter<Name extends string, Schema extends TSchema>(
  name: Name,
  schema: Schema,
  required?: boolean,
): QueryParameter<Name, Schema>;
export function parameter(name: string, schema: TSchema, required = false) {
  return { name, schema, ...(required && { required: true }) };
}

export const pagination = (max = 100, defaultLimit = 50) =>
  [
    parameter("cursor", Type.String()),
    parameter(
      "limit",
      Type.Integer({ minimum: 1, maximum: max, default: defaultLimit }),
    ),
  ] as const;

export const searchQuery = <Required extends boolean = false>(
  required?: Required,
) =>
  parameter("q", Type.String({ maxLength: 80 }), required) as QueryParameter<
    "q",
    ReturnType<typeof Type.String>
  > &
    (Required extends true ? { required: true } : {});

export const seasonQuery = <Required extends boolean = false>(
  required?: Required,
) =>
  parameter(
    "season",
    Type.Integer({ minimum: 1992, maximum: 2200 }),
    required,
  ) as QueryParameter<"season", ReturnType<typeof Type.Integer>> &
    (Required extends true ? { required: true } : {});

export const sourceWorkspacesQuery = parameter(
  "sourceWorkspaceIds",
  Type.Array(Id, { minItems: 1, maxItems: 50, uniqueItems: true }),
);
