import {
  qualificationRankings,
  qualificationScores,
} from "../domain/qualificationRankings.js";
import { HttpError } from "../errors.js";
import {
  type Context,
  type ServiceRouter,
  identifier,
  input,
  notFound,
} from "../http/router.js";

async function readRankings(ctx: Context, mode: "average_score" | "record") {
  const event = input(identifier, ctx.params.event);
  const tournament = await ctx.db.tournament.findUnique({
    where: { key: event },
    select: {
      teams: { select: { teamNumber: true }, take: 1001 },
      matches: qualificationScores,
    },
  });
  if (!tournament) notFound("Tournament not found");
  if (tournament.teams.length > 1000 || tournament.matches.length > 1000)
    throw new HttpError(
      503,
      "RANKINGS_UNAVAILABLE",
      "Tournament rankings are unavailable",
    );
  return qualificationRankings(
    tournament.teams.map(({ teamNumber }) => teamNumber),
    tournament.matches,
    mode,
  );
}

export function registerEventRankings(router: ServiceRouter) {
  router.add(
    "GET",
    "/v1/analysis/tournament/:event/average-score",
    "session",
    (ctx) => readRankings(ctx, "average_score"),
  );
  router.add("GET", "/v1/analysis/tournament/:event/record", "session", (ctx) =>
    readRankings(ctx, "record"),
  );
}
