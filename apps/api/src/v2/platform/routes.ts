import type { OperationId } from "@lovat/contracts";
import type { AccessProof } from "./tokens.js";
import type { Authorization } from "./authorization.js";
import { fail } from "./problem.js";

export type RouteContext = {
  request: Request;
  params: Record<string, string>;
  query: Record<string, string>;
  repeatedQuery?: Record<string, string[]>;
  input: unknown;
  key: string;
  clientAddress: string;
  proof?: AccessProof;
  authorization?: Authorization;
};
export type RouteResult = {
  data: unknown;
  status?: number;
  replayed?: boolean;
  location?: string;
  generatedAt?: string;
  dataRevision?: string;
};
export type RouteBinding = {
  operationId: OperationId;
  authentication: "anonymous" | "proof" | "session";
  queries?: readonly string[];
  repeatedQueries?: Readonly<Record<string, number>>;
  maxBodyBytes?: number;
  validator?: boolean;
  finalAuthorization?: "current" | "refresh" | "revocation-acknowledgement";
  minimumRevision?: boolean;
  handle: (context: RouteContext) => RouteResult | Promise<RouteResult>;
};
export function session(context: RouteContext): Authorization {
  return context.authorization ?? fail(401, "invalid_session");
}
export function proof(context: RouteContext): AccessProof {
  return context.proof ?? fail(401, "invalid_authentication_proof");
}
