import type { Preferences } from "@lovat/contracts";
import type { Authorization } from "../../platform/authorization.ts";
import type { RouteBinding } from "../../platform/routes.ts";
import { session } from "../../platform/routes.ts";
import { canonical, hmac, equal } from "../../platform/crypto.ts";
import { representation, etag } from "../../platform/http.ts";
import { fail } from "../../platform/problem.ts";
import type { PreferencesService } from "./service.ts";

export function preferenceRoutes(
  service: PreferencesService,
  revisionKey: string,
): RouteBinding[] {
  function revision(state: Authorization, number: string) {
    const payload = Buffer.from(
      canonical({
        user: state.identityId,
        workspace: state.workspace?.id,
        revision: number,
      }),
    ).toString("base64url");
    return `${payload}.${hmac(revisionKey, payload)}`;
  }
  function result(state: Authorization, data: Preferences) {
    return {
      data,
      generatedAt: data.updatedAt,
      dataRevision: revision(state, data.revision),
    };
  }
  function tag(state: Authorization, data: Preferences) {
    const value = result(state, data);
    return etag(
      representation(value.data, value.generatedAt, value.dataRevision),
    );
  }
  function checkMinimum(
    request: Request,
    state: Authorization,
    current: string,
  ) {
    const header = request.headers.get("x-lovat-min-revision");
    if (!header) return;
    const [payload, signature, extra] = header.split(".");
    if (
      !payload ||
      !signature ||
      extra ||
      header.length > 1024 ||
      !equal(signature, hmac(revisionKey, payload))
    )
      fail(400, "invalid_revision");
    let decoded: { user: string; workspace: string; revision: string };
    try {
      decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    } catch {
      return fail(400, "invalid_revision");
    }
    if (
      decoded.user !== state.identityId ||
      decoded.workspace !== state.workspace?.id
    )
      fail(409, "revision_scope_mismatch");
    if (!/^\d+$/.test(decoded.revision)) fail(400, "invalid_revision");
    if (BigInt(decoded.revision) > BigInt(current))
      fail(503, "revision_not_available");
  }
  return [
    {
      operationId: "preferences.get",
      authentication: "session",
      validator: true,
      minimumRevision: true,
      handle(context) {
        const state = session(context);
        const data = service.get(state);
        checkMinimum(context.request, state, data.revision);
        return result(state, data);
      },
    },
    {
      operationId: "preferences.update",
      authentication: "session",
      validator: true,
      finalAuthorization: "refresh",
      async handle(context) {
        const state = session(context);
        const expected = context.request.headers.get("if-match");
        if (!expected) fail(428, "precondition_required");
        if (!/^"[A-Za-z0-9_-]{43}"$/.test(expected))
          fail(400, "invalid_validator");
        const update = await service.update(
          state,
          context.key,
          context.input as Parameters<PreferencesService["update"]>[2],
          expected,
          (value) => tag(state, value as Preferences),
        );
        return { ...result(state, update.data), replayed: update.replayed };
      },
    },
  ];
}
