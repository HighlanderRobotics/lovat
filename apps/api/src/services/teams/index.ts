import type { PrismaClient } from "@lovat/db";

export function createTeams(db: PrismaClient) {
  return {
    async names(numbers: readonly number[]) {
      if (!numbers.length) {
        return new Map<number, string>();
      }

      const teams = await db.team.findMany({
        where: { number: { in: [...numbers] } },
        select: { number: true, name: true },
      });

      return new Map(teams.map((team) => [team.number, team.name]));
    },
  };
}
