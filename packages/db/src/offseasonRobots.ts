import type { Prisma } from "./generated/prisma/client.js";

export interface RobotAlias {
  providerParticipantKey: string;
  parentTeamNumber: number;
  variant: string;
  displayName: string;
}

function numberFromKey(value: string) {
  if (!/^frc[1-9]\d*$/.test(value)) throw new Error("Missing numeric mapping for " + value);
  const n = Number(value.slice(3));
  if (!Number.isSafeInteger(n) || n > 2_147_483_647) throw new Error("Invalid team number");
  return n;
}

/** TBA specifies event-local numeric -> suffixed participant remaps. A mere 99xx
 * team number is never proof of a B robot. Accept both forms from provider reads.
 */
export function participantResolver(remaps: Record<string, string> = {}) {
  const aliases = new Map<string, string>();
  for (const [numeric, alias] of Object.entries(remaps)) {
    numberFromKey(numeric);
    if (alias === numeric) continue;
    if (aliases.has(alias) || remaps[alias]) throw new Error("Ambiguous participant mapping: " + alias);
    aliases.set(alias, numeric);
  }
  return (key: string): { teamNumber: number; alias: RobotAlias | null } => {
    const numeric = aliases.get(key) ?? key;
    const teamNumber = numberFromKey(numeric);
    const external = remaps[numeric];
    if (!external || external === numeric) return { teamNumber, alias: null };
    const match = /^frc([1-9]\d*)([A-Za-z]{1,3})$/.exec(external);
    // Numeric-to-numeric mappings existed before variant support. Keep their
    // numeric participant identity and do not infer a B/C robot from them.
    if (!match) {
      numberFromKey(external);
      return { teamNumber, alias: null };
    }
    const parentTeamNumber = numberFromKey("frc" + match[1]);
    const variant = match[2]!.toUpperCase();
    return {
      teamNumber,
      alias: {
        providerParticipantKey: external,
        parentTeamNumber,
        variant,
        displayName: String(parentTeamNumber) + variant,
      },
    };
  };
}

/** Never silently overwrite a proven event-local robot with another robot.
 * Changes to a published remap require explicit review of existing reports.
 * One immutable identity is shared by roster import and match-slot import.
 */
export async function ensureEventRobot(
  tx: Prisma.TransactionClient,
  tournamentKey: string,
  teamNumber: number,
  alias: RobotAlias | null,
) {
  const where = { tournamentKey_teamNumber: { tournamentKey, teamNumber } };
  if (!alias) {
    const known = await tx.eventRobotBuild.findUnique({ where, select: { id: true } });
    if (known) throw new Error("Removed robot remap requires reconciliation: " + tournamentKey + "/" + teamNumber);
    return null;
  }
  const build = await tx.eventRobotBuild.upsert({
    where,
    create: { tournamentKey, teamNumber, ...alias },
    update: {},
  });
  if (build.providerParticipantKey !== alias.providerParticipantKey) {
    throw new Error("Changed robot remap requires reconciliation: " + tournamentKey + "/" + teamNumber);
  }
  return build;
}

export function eventRobotName(
  teamName: string,
  build: { displayName: string } | null | undefined,
) {
  return build?.displayName ?? teamName;
}

/** Broad numeric-team aggregates cannot identify which physical alias was meant.
 * Exact-event reads are safe; broad reads preserve ordinary FRC team history
 * while excluding all explicit offseason alias evidence (even unlinked slots).
 */
export const isOffseasonEvent = (eventType: number | null | undefined) =>
  eventType === 99 || eventType === 100;

/** Unsuffixed offseason entries can be different physical robots too.
 * Only a single-event request may use offseason reports. Ambiguous suffix
 * evidence that has no verified build association is excluded even there.
 */
export function offseasonAnalysisFilter(singleEvent: boolean): Prisma.TeamMatchDataWhereInput {
  const numericOrUnknown = [
    { externalParticipantKey: null },
    ...Array.from("0123456789", (digit) => ({ externalParticipantKey: { endsWith: digit } })),
  ];
  return singleEvent ? {
    OR: [{ robotBuildId: { not: null } }, ...numericOrUnknown],
  } : {
    robotBuildId: null,
    AND: [
      { OR: numericOrUnknown },
      { OR: [{ tournament: { eventType: null } }, { tournament: { eventType: { notIn: [99, 100] } } }] },
    ],
  };
}
