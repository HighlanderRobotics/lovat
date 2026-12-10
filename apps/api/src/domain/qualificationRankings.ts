export const qualificationScores = {
  where: { competitionLevel: "QUALIFICATION", status: "COMPLETED" },
  select: {
    winningAlliance: true,
    alliances: { select: { color: true, score: true } },
    teamSlots: {
      select: {
        teamNumber: true,
        alliance: true,
        disqualified: true,
        surrogate: true,
      },
    },
  },
  take: 1001,
} as const;

type Alliance = "RED" | "BLUE";
type Qualification = {
  winningAlliance: Alliance | null;
  alliances: { color: Alliance; score: number | null }[];
  teamSlots: {
    teamNumber: number;
    alliance: Alliance | null;
    disqualified: boolean | null;
    surrogate: boolean | null;
  }[];
};

export function qualificationRankings(
  roster: readonly number[],
  matches: readonly Qualification[],
  mode: "average_score" | "record",
) {
  const stats = new Map(
    roster.map((team) => [
      team,
      {
        wins: 0,
        losses: 0,
        ties: 0,
        included: 0,
        excluded: 0,
        score: 0,
        unresolved: false,
      },
    ]),
  );
  for (const match of matches) {
    const red = match.alliances.find(({ color }) => color === "RED")?.score;
    const blue = match.alliances.find(({ color }) => color === "BLUE")?.score;
    const seen = new Set<number>();
    for (const slot of match.teamSlots) {
      const row = stats.get(slot.teamNumber);
      if (!row) continue;
      if (seen.has(slot.teamNumber)) {
        row.unresolved = true;
        continue;
      }
      seen.add(slot.teamNumber);
      if (slot.surrogate) {
        row.excluded++;
        continue;
      }
      if (
        !slot.alliance ||
        slot.surrogate === null ||
        slot.disqualified !== false ||
        red == null ||
        blue == null ||
        red < 0 ||
        blue < 0 ||
        (!match.winningAlliance && red !== blue)
      ) {
        row.excluded++;
        row.unresolved = true;
        continue;
      }
      row.included++;
      if (slot.alliance === match.winningAlliance) row.wins++;
      else if (match.winningAlliance) row.losses++;
      else row.ties++;
      row.score += slot.alliance === "RED" ? red : blue;
    }
  }
  const rows = [...stats]
    .map(([teamNumber, row]) => ({
      teamNumber,
      value:
        row.included && !row.unresolved
          ? mode === "record"
            ? (row.wins + 0.5 * row.ties) / row.included
            : row.score / row.included
          : null,
      includedMatches: row.included,
      excludedMatches: row.excluded,
      record: { wins: row.wins, losses: row.losses, ties: row.ties },
    }))
    .sort(
      (a, b) =>
        (b.value ?? -Infinity) - (a.value ?? -Infinity) ||
        a.teamNumber - b.teamNumber,
    );
  let previous: number | null = null;
  let rank = 0;
  return rows.map((row, index) => {
    if (row.value !== previous) rank = index + 1;
    previous = row.value;
    return { ...row, rank: row.value === null ? null : rank };
  });
}
