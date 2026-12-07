import { z } from "zod";
import { canonical, digest } from "../../platform/crypto.js";
import type { Authorization } from "../../platform/authorization.js";
import type { Transaction } from "../../platform/database.js";
import { fail } from "../../platform/problem.js";

const reportKey = z.tuple([
  z.enum(["legacy", "game"]),
  z.string().min(1).max(128),
]);
const optionalNote = z.object({ notes: z.string().optional() });
export const capturedNote = (data: unknown) =>
  optionalNote.safeParse(data).data?.notes ?? "";
export function noteRevision(text: string, submittedAt: Date) {
  return digest(canonical([text, submittedAt.toISOString()]));
}

export async function visibleReport(
  tx: Transaction,
  state: Authorization,
  reportId: string,
) {
  if (!state.workspace || !state.role || !state.user.emailVerified)
    fail(404, "resource_not_found");
  const mapping = await tx.appResourceMapping.findUnique({
    where: { id: reportId },
  });
  if (mapping && mapping.kind !== "report") fail(404, "resource_not_found");
  let encoded: unknown;
  if (mapping) {
    try {
      encoded = JSON.parse(mapping.legacyKey);
    } catch {
      fail(404, "resource_not_found");
    }
  } else {
    if (!z.uuid().safeParse(reportId).success) fail(404, "resource_not_found");
    const [legacy, game] = await Promise.all([
      tx.scoutReport.findUnique({
        where: { uuid: reportId },
        select: { uuid: true },
      }),
      tx.gameReport.findUnique({
        where: { uuid: reportId },
        select: { uuid: true },
      }),
    ]);
    if (Boolean(legacy) === Boolean(game)) fail(404, "resource_not_found");
    encoded = [legacy ? "legacy" : "game", reportId];
  }
  const [kind, uuid] =
    reportKey.safeParse(encoded).data ?? fail(404, "resource_not_found");
  const row =
    kind === "legacy"
      ? await tx.scoutReport.findFirst({
          where: { uuid, training: false },
          select: {
            notes: true,
            startTime: true,
            submittedAt: true,
            scouter: { select: { sourceTeamNumber: true } },
            teamMatchData: {
              select: { tournament: { select: { seasonYear: true } } },
            },
            inProgress: {
              select: { submittedAt: true, schemaVersion: true, payload: true },
            },
          },
        })
      : await tx.gameReport.findFirst({
          where: { uuid, training: false },
          select: {
            data: true,
            gameId: true,
            gameVersion: true,
            reportVersion: true,
            seasonYear: true,
            startTime: true,
            createdAt: true,
            scouter: { select: { sourceTeamNumber: true } },
          },
        });
  if (!row) fail(404, "resource_not_found");
  const owner = row.scouter.sourceTeamNumber;
  const own = owner === state.workspace.teamNumber;
  if (!own) {
    // Hold the grant through the transaction so revocation and conditional
    // responses have a single authorization ordering.
    const grant = await tx.$queryRaw<{ sourceWorkspaceId: string }[]>`
      SELECT g."sourceWorkspaceId" FROM "AppSourceGrant" g
      JOIN "AppWorkspace" w ON w.id = g."sourceWorkspaceId"
      WHERE g."viewerWorkspaceId" = ${state.workspace.id}
        AND w."legacyTeamNumber" = ${owner}
        AND g."revokedAt" IS NULL
      FOR SHARE OF g
    `;
    if (!grant.length) fail(404, "resource_not_found");
  }
  if ("notes" in row) {
    return {
      uuid,
      kind: "legacy" as const,
      own,
      canEdit: own && state.role === "admin",
      notes: row.notes,
      startTime: row.startTime,
      submittedAt:
        row.submittedAt ?? row.inProgress?.submittedAt ?? row.startTime,
      captureVersion: String(row.inProgress?.schemaVersion ?? 1),
      gameVersion: "2026-v1",
      season: row.teamMatchData.tournament.seasonYear,
      captured: row.inProgress?.payload,
    };
  }
  return {
    uuid,
    kind: "game" as const,
    own,
    canEdit: own && state.role === "admin",
    notes: capturedNote(row.data),
    startTime: row.startTime,
    submittedAt: row.createdAt,
    captureVersion: String(row.reportVersion),
    gameVersion: row.gameId + ":v" + row.gameVersion,
    season: row.seasonYear,
    captured: row.data,
  };
}

export async function registerReportId(
  tx: Transaction,
  reportId: string,
  report: Awaited<ReturnType<typeof visibleReport>>,
) {
  const key = JSON.stringify([report.kind, report.uuid]);
  await tx.appResourceMapping.createMany({
    data: [{ id: reportId, kind: "report", legacyKey: key }],
    skipDuplicates: true,
  });
  const mapping = await tx.appResourceMapping.findUnique({
    where: { id: reportId },
  });
  if (mapping?.kind !== "report" || mapping.legacyKey !== key)
    fail(409, "report_identity_changed");
}

export function reportCaptureRevision(report: {
  kind: "legacy" | "game";
  uuid: string;
  captureVersion: string;
  startTime: Date;
}) {
  return digest(
    canonical([
      report.kind,
      report.uuid,
      report.captureVersion,
      report.startTime.toISOString(),
    ]),
  );
}
