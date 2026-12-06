import type { Prisma } from "@lovat/db";

/** Preferences can narrow these grants. They never grant access themselves. */
export function authorizedWorkspaceSources(
  viewerWorkspaceId: string,
): Prisma.AppWorkspaceWhereInput {
  return {
    OR: [
      { id: viewerWorkspaceId },
      { grantedTo: { some: { viewerWorkspaceId, revokedAt: null } } },
    ],
  };
}

export function allows<T>(
  rule: { mode: "INCLUDE" | "EXCLUDE"; items: T[] },
  value: T,
) {
  return rule.items.includes(value) === (rule.mode === "INCLUDE");
}
