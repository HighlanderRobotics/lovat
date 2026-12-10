import { createHash, randomUUID } from "node:crypto";
import { db } from "@lovat/db";
import { resourceSchemas } from "@lovat/api/dashboard";
const eventId = "2026casnf",
  teamNumber = 8033;
const url = new URL(process.env.DATABASE_URL ?? "");
if (
  process.env.LOVAT_SEED_ENVIRONMENT !== "staging" ||
  url.hostname !== process.env.LOVAT_SEED_DATABASE_HOST ||
  String(url.port) !== process.env.LOVAT_SEED_DATABASE_PORT ||
  !url.port
)
  throw new Error("Verified staging database context is required");
const id = (name) => {
  const h = createHash("sha256")
    .update("lovat-rewrite-demo-v1:" + name)
    .digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
try {
  const owner = await db.user.findFirstOrThrow({
    where: { teamNumber, role: "SCOUTING_LEAD" },
    select: { id: true },
  });
  const match = await db.match.findFirstOrThrow({
    where: { tournamentKey: eventId, competitionLevel: "QUALIFICATION" },
    orderBy: { matchNumber: "asc" },
    include: {
      teamSlots: { orderBy: [{ alliance: "asc" }, { station: "asc" }] },
    },
  });
  const teams = await db.teamTournament.findMany({
    where: { tournamentKey: eventId },
    orderBy: { teamNumber: "asc" },
  });
  const base = {
    hint: "",
    required: false,
    minimum: 0,
    maximum: 10,
    maxPhotos: 1,
    options: [],
  };
  const questions = [
    {
      ...base,
      id: id("rating"),
      kind: "Rating",
      title: "Electrical reliability (example)",
      minimum: 1,
      required: true,
    },
    {
      ...base,
      id: id("photo"),
      kind: "Photo",
      title: "Robot photo",
      maxPhotos: 3,
    },
    {
      ...base,
      id: id("single"),
      kind: "Single select",
      title: "Example drive condition",
      options: [
        { id: id("good"), label: "Ready", hint: "" },
        { id: id("repair"), label: "Needs repair", hint: "" },
      ],
    },
    {
      ...base,
      id: id("multi"),
      kind: "Multiple Select",
      title: "Example observations",
      maximum: 2,
      options: [
        { id: id("intake"), label: "Intake checked", hint: "" },
        { id: id("drive"), label: "Drive checked", hint: "" },
      ],
    },
    {
      ...base,
      id: id("notes"),
      kind: "Short Answer Text",
      title: "Notes",
      hint: "Record what you observed.",
    },
  ];
  const resources = [];
  for (const target of ["team", "match", "alliance"]) {
    const formId = id("form:" + target);
    const responses = teams.slice(0, 4).map((team, i) => ({
      id: id(`response:${target}:${i}`),
      formId,
      version: 1,
      team: target === "alliance" ? null : team.teamNumber,
      match: target === "team" ? null : `Q${match.matchNumber}`,
      alliance: target === "alliance" ? (i % 2 ? "red" : "blue") : null,
      scouter: `Example Scout ${i + 1} (demo)`,
      receivedAt: "2026-03-21T18:00:00.000Z",
      answers: {
        [id("rating")]: 6 + i,
        [id("photo")]: [],
        [id("single")]: id("good"),
        [id("multi")]: [id("drive")],
        [id("notes")]:
          "EXAMPLE DATA — synthetic staging observation, not an assessment of this team.",
      },
      questions,
    }));
    resources.push([
      "forms",
      {
        id: formId,
        name: `[Example] ${eventId} ${target === "team" ? "Pit Scouting" : target === "match" ? "Match Observations" : "Alliance Observations"}`,
        description:
          "EXAMPLE DATA — synthetic records for testing the rewrite dashboard.",
        target,
        owner: "Example Team 8033",
        questions,
        version: 1,
        acceptResponses: true,
        committed: true,
        responses,
        assignments:
          target === "team"
            ? Object.fromEntries(
                teams
                  .slice(0, 6)
                  .map((t, i) => [
                    t.teamNumber,
                    [`Example Scout ${i + 1} (demo)`],
                  ]),
              )
            : {},
        shifts: [],
        local: false,
      },
    ]);
  }
  resources.push([
    "templates",
    {
      id: id("template"),
      name: "[Example] Pit Scouting",
      target: "team",
      creator: "Example Team 8033",
      version: 1,
      questions,
    },
  ]);
  resources.push([
    "strategies",
    {
      id: id("strategy"),
      eventId,
      matchKey: match.key,
      label: `[Example] Q${match.matchNumber}`,
      private: false,
      participants: match.teamSlots.map((t) => t.teamNumber),
      notes: {
        auto: "EXAMPLE DATA — discuss starting positions.",
        teleop: "EXAMPLE DATA — synthetic plan for dashboard testing.",
        endgame: "EXAMPLE DATA — reserve time to return.",
      },
      boards: {
        auto: [
          {
            id: id("stroke"),
            color: "#b59aff",
            width: 3,
            points: [
              [0.15, 0.25],
              [0.35, 0.5],
              [0.55, 0.4],
            ],
          },
        ],
        teleop: [],
        endgame: [],
      },
      updatedAt: "2026-03-21T18:00:00.000Z",
    },
  ]);
  for (const [kind, unvalidated] of resources) {
    const value = resourceSchemas[kind].parse(unvalidated);
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(${teamNumber})::text`;
      const key = { teamNumber, kind, id: value.id };
      if (
        await tx.dashboardResource.findUnique({
          where: { teamNumber_kind_id: key },
        })
      )
        return;
      const revision = randomUUID();
      await tx.dashboardResource.create({
        data: { ...key, ownerId: owner.id, payload: value, revision },
      });
      await tx.dashboardResourceRevision.create({
        data: {
          teamNumber,
          commandId: id("seed:" + kind + ":" + value.id),
          kind,
          resourceId: value.id,
          actorId: owner.id,
          requestHash: "staging-example-seed-v1",
          revision,
          payload: value,
        },
      });
    });
  }
  await db.mutablePicklist.upsert({
    where: { uuid: id("picklist") },
    update: {},
    create: {
      uuid: id("picklist"),
      name: "[Example] 2026casnf event roster",
      tournamentKey: eventId,
      authorId: owner.id,
      teams: teams.map((t) => t.teamNumber),
    },
  });
  console.log(
    JSON.stringify({
      environment: "staging",
      eventId,
      exampleResources: resources.length,
      forms: 3,
      templates: 1,
      strategyPlans: 1,
      manualPicklists: 1,
      exampleFormResponses: 12,
    }),
  );
} finally {
  await db.$disconnect();
}
