import { canonical, digest } from "../../platform/crypto.js";

// Both schedule and roster must fingerprint the same ordered projection.
export const rosterRobotBuildSelection = {
  select: { id: true, teamNumber: true, displayName: true },
  orderBy: { teamNumber: "asc" },
} as const;

export function eventRosterRevision(
  event: unknown,
  roster: readonly unknown[],
  robotBuilds: readonly {
    id: string;
    teamNumber: number;
    displayName: string;
  }[],
) {
  return digest(canonical({ event, roster, robotBuilds }));
}
