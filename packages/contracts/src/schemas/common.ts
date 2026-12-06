import { type Static, type TSchema, Type } from "@sinclair/typebox";

export const Id = Type.String({ minLength: 1, maxLength: 128 });

export const Timestamp = Type.String({
  pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$",
});

export const Role = Type.Union([Type.Literal("admin"), Type.Literal("member")]);

export const Problem = Type.Object(
  {
    type: Type.String(),
    title: Type.String(),
    status: Type.Integer(),
    code: Type.String(),
    detail: Type.String(),
    requestId: Type.String(),
    fieldErrors: Type.Optional(
      Type.Array(
        Type.Object(
          { path: Type.String(), code: Type.String(), message: Type.String() },
          { additionalProperties: false },
        ),
      ),
    ),
  },
  { additionalProperties: false },
);

export type Problem = Static<typeof Problem>;

export const Envelope = <T extends TSchema>(data: T) =>
  Type.Object(
    {
      data,
      meta: Type.Object(
        {
          schemaVersion: Type.Literal(2),
          generatedAt: Timestamp,
          dataRevision: Type.Optional(
            Type.String({ minLength: 1, maxLength: 1024 }),
          ),
        },
        { additionalProperties: false },
      ),
    },
    { additionalProperties: false },
  );

export const nullableId = Type.Union([Id, Type.Null()]);

export const nullableTimestamp = Type.Union([Timestamp, Type.Null()]);

export const Freshness = Type.Object(
  {
    updatedAt: nullableTimestamp,
    state: Type.Union([
      Type.Literal("current"),
      Type.Literal("stale"),
      Type.Literal("pending"),
      Type.Literal("unavailable"),
    ]),
  },
  { additionalProperties: false },
);

export const nullableNumber = Type.Union([Type.Number(), Type.Null()]);
