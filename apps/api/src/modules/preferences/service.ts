import type { Static } from "@sinclair/typebox";
import { PreferencePatch } from "@lovat/contracts";
import {
  Authorizer,
  projectPreferences,
  type Authorization,
} from "../../platform/authorization.ts";
import {
  receipt,
  transaction,
  json,
  type Database,
} from "../../platform/database.ts";
import { canonical } from "../../platform/crypto.ts";
import { normalizeRules } from "../../platform/policy.ts";
import { fail } from "../../platform/problem.ts";

export class PreferencesService {
  constructor(
    private db: Database,
    private auth: Authorizer,
  ) {}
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
    const result = await transaction(this.db, async (tx) => {
      await this.auth.lockCurrent(tx, state);
      const entry = await receipt(
        tx,
        {
          principalId: state.identityId,
          workspaceId: state.workspace!.id,
          operationId: "preferences.update",
          key,
        },
        { input: normalized, expected },
      );
      if (entry.previous)
        return {
          data: entry.previous.result as unknown as ReturnType<
            typeof projectPreferences
          >,
          replayed: true,
        };
      const where = {
        identityId_workspaceId: {
          identityId: state.identityId,
          workspaceId: state.workspace!.id,
        },
      };
      const stored = await tx.appPreferences.findUniqueOrThrow({ where });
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
          where: { ...where.identityId_workspaceId, revision: stored.revision },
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
            workspaceId: state.workspace!.id,
            operationId: "preferences.update",
            resourceId: state.identityId,
            revision: updated.revision,
          },
        });
        await tx.appOutbox.create({
          data: {
            aggregateId: `${state.identityId}:${state.workspace!.id}`,
            revision: updated.revision,
            eventType: "preferences.updated",
            payload: {
              identityId: state.identityId,
              workspaceId: state.workspace!.id,
              revision: updated.revision,
            },
          },
        });
      }
      const data = projectPreferences(updated);
      await entry.save(data);
      return { data, replayed: false };
    });
    await this.auth.invalidatePreferences(state, result.data.revision);
    return result;
  }
}
