import { Problem } from "@lovat/contracts";
import { Value } from "@sinclair/typebox/value";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;
  readonly fieldErrors: Problem["fieldErrors"];

  constructor(status: number, requestId: string | null, body?: unknown) {
    const problem =
      Value.Check(Problem, body) && body.status === status ? body : undefined;
    super(problem?.detail ?? "Lovat API returned an unexpected response");
    this.name = "ApiClientError";

    this.status = status;
    this.code = problem?.code ?? "invalid_api_response";
    this.requestId = requestId ?? problem?.requestId ?? null;
    this.fieldErrors = problem?.fieldErrors;
  }
}
