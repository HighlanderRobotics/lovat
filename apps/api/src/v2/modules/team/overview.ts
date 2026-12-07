import type { AnalysisResponse } from "@lovat/api";
import type { OperationOutput } from "@lovat/contracts";
import type { Transaction } from "../../platform/database.js";
import { etag, representation } from "../../platform/http.js";
import { resourceIds } from "../../platform/mapping.js";
import { fail } from "../../platform/problem.js";
import { officialSnapshot } from "../events/rankings.js";
import { labelFor } from "../events/schedule.js";

type Overview = OperationOutput<"team.overview">;
type Favorite = OperationOutput<"team.favorite.get">;
type Timeline = NonNullable<AnalysisResponse["teams"][string]["timeline"]>;

export const overviewScoreMetrics = [
  "rawLovatScore",
  "rawAutoPoints",
  "rawTeleopPoints",
] as const;
const cards = [
  { id: "rawLovatScore", label: "Raw Lovat Score", origin: "lovat" },
  { id: "adjustedLovatScore", label: "Adjusted Lovat Score", origin: "lovat" },
  { id: "opr", label: "OPR", origin: "tba" },
  { id: "epa", label: "EPA", origin: "statbotics" },
  { id: "xp", label: "xP", origin: "match13" },
] as const;

export async function projectTeamOverview(
  tx: Transaction,
  input: {
    team: Overview["team"];
    scope: Overview["scope"];
    events: { id: string; key: string }[];
    timeline: Timeline;
    inputRevision: string;
    rawMetric?: Overview["metrics"][number];
    favorite: { data: Favorite; generatedAt: string };
  },
): Promise<Overview> {
  const { team, scope, events, timeline, favorite } = input;
  const event = events.length === 1 ? events[0] : null;
  const ranks = event
    ? await tx.tournament.findUnique({
        where: { key: event.key },
        select: { officialRankings: true },
      })
    : null;
  const snapshot = officialSnapshot.safeParse(ranks?.officialRankings);
  const rank = snapshot.success
    ? snapshot.data.rankings.find(
        ({ teamNumber }) => teamNumber === team.teamNumber,
      )
    : undefined;
  const byEvent = new Map(
    events.map((entry, order) => [entry.key, { ...entry, order }]),
  );
  const bySlot = new Map(timeline.map((point) => [point.matchKey, point]));
  const [attendance, slots] = await Promise.all([
    tx.teamTournament.findMany({
      where: {
        teamNumber: team.teamNumber,
        tournamentKey: { in: events.map(({ key }) => key) },
      },
      orderBy: { tournamentKey: "asc" },
      select: { tournamentKey: true },
    }),
    tx.teamMatchData.findMany({
      where: { teamNumber: team.teamNumber, key: { in: [...bySlot.keys()] } },
      select: {
        key: true,
        tournamentKey: true,
        matchKey: true,
        matchType: true,
        matchNumber: true,
        match: { select: { displayOrder: true, setNumber: true } },
      },
    }),
  ]);
  if (slots.length !== timeline.length) fail(409, "revision_changed");
  const page = slots
    .map((slot) => {
      const level =
        slot.matchType === "QUALIFICATION" ? "qualification" : "playoff";
      const event = byEvent.get(slot.tournamentKey)!;
      return {
        id:
          slot.matchKey ??
          event.key +
            "_" +
            (level === "qualification" ? "qm" : "em") +
            slot.matchNumber,
        eventId: event.id,
        eventOrder: event.order,
        slot,
        label: labelFor(level, slot.matchNumber, slot.match?.setNumber ?? null),
      };
    })
    .sort(
      (a, b) =>
        a.eventOrder - b.eventOrder ||
        (a.slot.match?.displayOrder ?? a.slot.matchNumber) -
          (b.slot.match?.displayOrder ?? b.slot.matchNumber) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, 100);
  const participation = attendance.map((entry) =>
    JSON.stringify([entry.tournamentKey, String(team.teamNumber)]),
  );
  const [matches, participants] = await Promise.all([
    resourceIds(
      tx,
      "match",
      page.map(({ id }) => id),
    ),
    resourceIds(tx, "participant", participation),
  ]);
  const metrics = cards.map((card): Overview["metrics"][number] => {
    if (card.id === "rawLovatScore" && input.rawMetric)
      return {
        ...input.rawMetric,
        descriptor: {
          ...input.rawMetric.descriptor,
          label: card.label,
          shortLabel: card.label,
        },
      };
    const unavailable =
      card.id === "rawLovatScore" || card.id === "adjustedLovatScore";
    return {
      descriptor: {
        metricId: card.id,
        definitionVersion: "1",
        label: card.label,
        shortLabel: card.label,
        categoryId: "overview",
        unit: "points",
        precision: 2,
        direction: "higher",
        renderer: "numeric",
        relatedMetricIds: [],
        definitionText: card.label,
      },
      result: {
        value: null,
        availability: unavailable ? "unsupported" : "missing",
        reasonCode: unavailable
          ? "unsupported_definition"
          : "provider_data_unavailable",
        samples: {
          reportCount: 0,
          matchCount: 0,
          excludedReportCount: 0,
          missingMatchCount: 0,
        },
        rank: null,
        provenance: {
          origin: card.origin,
          definitionVersion: "1",
          inputRevision: input.inputRevision,
          updatedAt: null,
        },
      },
    };
  });
  return {
    team,
    scope,
    participantIds: participation.map((key) => participants.get(key)!),
    photoMediaId: null,
    official: {
      eventId: event?.id ?? null,
      rank: rank?.rank ?? null,
      record: rank?.record ?? null,
    },
    metrics,
    history: {
      state: "unavailable",
      text: null,
      generatedAt: null,
      authoring: null,
      sources: [],
    },
    scoreSeries: {
      definitionVersion: input.rawMetric?.descriptor.definitionVersion ?? "1",
      unit: "points",
      items: page.map((row) => {
        const metric = (id: string) => {
          const value = bySlot.get(row.slot.key)?.metrics[id]?.value;
          return typeof value === "number" && Number.isFinite(value)
            ? value
            : null;
        };
        return {
          matchId: matches.get(row.id)!,
          eventId: row.eventId,
          label: row.label,
          total: metric("rawLovatScore"),
          auto: metric("rawAutoPoints"),
          teleop: metric("rawTeleopPoints"),
        };
      }),
      truncated: slots.length > page.length,
    },
    favorite: {
      ...favorite.data,
      resourceEtag: etag(representation(favorite.data, favorite.generatedAt)),
    },
  };
}
