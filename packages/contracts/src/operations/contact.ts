import type { OperationDefinition } from "./http.js";
import { Id } from "../schemas/common.js";
import { Type } from "@sinclair/typebox";

export const contactOperations = {
  "contact.create": {
    method: "POST",
    path: "/v2/app/contact",
    input: Type.Object(
      { subject: Type.String(), message: Type.String() },
      { additionalProperties: false },
    ),
    output: Type.Object(
      { contactId: Id, status: Type.Literal("accepted") },
      { additionalProperties: false },
    ),
    statuses: [202],
  },
} as const satisfies Record<string, OperationDefinition>;
