import type { Static } from "@sinclair/typebox";
import { PreferencePatch } from "@lovat/contracts";
import {
  Authorizer,
  projectPreferences,
  type Authorization,
} from "../../platform/authorization.js";
import { receipt } from "../../platform/database.js";
import { canonical } from "../../platform/crypto.js";
import { normalizeRules } from "../../platform/policy.js";
import { fail } from "../../platform/problem.js";

export class PreferencesService {
  constructor(private auth: Authorizer) {}
  get(state: Authorization) {
    if (!state.user.emailVerified) fail(403, "verification_required");
    if (!state.workspace || !state.preferences)
      fail(403, "membership_required");
    return state.preferences;
  }

  async update(
    state: Authorization,
    key: string,
    input: Static<typeof PreferencePatch>,
    expected: string,
    tag: (value: unknown) => string,
  ) {
    const previous = this.get(state);
    const rules = normalizeRules(
      input.teamSourceRule ?? previous.teamSourceRule,
      input.tournamentSourceRule ?? previous.tournamentSourceRule,
    );
    const normalized = {
      ...input,
      ...(input.teamSourceRule ? { teamSourceRule: rules.teamSourceRule } : {}),
      ...(input.tournamentSourceRule
        ? { tournamentSourceRule: rules.tournamentSourceRule }
        : {}),
    };
    const workspaceId = state.workspace!.id;
    return this.auth.mutations.mutate(
      [this.auth.preferenceScope(state.identityId, workspaceId)],
      async (tx) => {
        await this.auth.lockCurrent(tx, state);
        const entry = await receipt(
          tx,
          {
            principalId: state.identityId,
            workspaceId,
            operationId: "preferences.update",
            key,
          },
          { input: normalized, expected },
        );
        const where = {
          identityId_workspaceId: {
            identityId: state.identityId,
            workspaceId,
          },
        };
        const stored = await tx.appPreferences.findUniqueOrThrow({ where });
        if (entry.previous)
          return {
            result: {
              data: entry.previous.result as unknown as ReturnType<
                typeof projectPreferences
              >,
              replayed: true,
            },
            revisions: [String(stored.revision)],
          };
        const current = projectPreferences(stored);
        if (tag(current) !== expected) fail(412, "revision_conflict");
        const season = input.season ?? current.season;
        const currentEventId =
          input.currentEventId === undefined
            ? current.currentEventId
            : input.currentEventId;
        if (currentEventId) {
          // Stable event mappings are opaque API IDs, not client-constructed keys.
          const event = await tx.appResourceMapping.findUnique({
            where: { id: currentEventId },
          });
          if (!event || event.kind !== "event") fail(422, "invalid_scope");
          const tournament = await tx.tournament.findUnique({
            where: { key: event.legacyKey },
            select: { seasonYear: true },
          });
          if (!tournament || tournament.seasonYear !== season)
            fail(422, "invalid_scope");
        }
        const changed =
          canonical({ season, currentEventId, ...rules }) !==
          canonical({
            season: current.season,
            currentEventId: current.currentEventId,
            teamSourceRule: current.teamSourceRule,
            tournamentSourceRule: current.tournamentSourceRule,
          });
        let updated = stored;
        if (changed) {
          const count = await tx.appPreferences.updateMany({
            where: {
              ...where.identityId_workspaceId,
              revision: stored.revision,
            },
            data: {
              season,
              currentEventId,
              ...rules,
              revision: { increment: 1 },
            },
          });
          if (count.count !== 1) fail(412, "revision_conflict");
          updated = await tx.appPreferences.findUniqueOrThrow({ where });
          await tx.appAudit.create({
            data: {
              actorId: state.identityId,
              workspaceId,
              operationId: "preferences.update",
              resourceId: state.identityId,
              revision: updated.revision,
            },
          });
          await tx.appOutbox.create({
            data: {
              aggregateId: `${state.identityId}:${workspaceId}`,
              revision: updated.revision,
              eventType: "preferences.updated",
              payload: {
                identityId: state.identityId,
                workspaceId,
                revision: updated.revision,
              },
            },
          });
        }
        const data = projectPreferences(updated);
        await entry.save(data);
        return {
          result: { data, replayed: false },
          revisions: [data.revision],
        };
      },
    );
  }
}
