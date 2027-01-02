import { questionKinds, validAnswers } from "@lovat/forms";
import { z } from "zod";

const id = z.string().min(1).max(128);
const text = z.string().max(10000);
const option = z
  .object({ id, label: z.string().trim().min(1), hint: text })
  .strict();
export const question = z
  .object({
    id,
    kind: z.enum(questionKinds),
    title: z.string().trim().min(1),
    hint: z.string(),
    required: z.boolean(),
    minimum: z.number().int().min(-1000).max(1000),
    maximum: z.number().int().min(-1000).max(1000),
    maxPhotos: z.number().int().min(1).max(10),
    options: z.array(option).max(50),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (
      q.kind === "Rating" &&
      (q.minimum >= q.maximum || q.maximum - q.minimum > 100)
    )
      ctx.addIssue({ code: "custom", message: "Invalid rating range" });
    if (
      ["Single select", "Multiple Select"].includes(q.kind) &&
      (q.options.length < 2 ||
        new Set(q.options.map((o) => o.id)).size !== q.options.length)
    )
      ctx.addIssue({ code: "custom", message: "Invalid choices" });
    if (
      q.kind === "Multiple Select" &&
      (q.minimum < 0 || q.maximum < q.minimum || q.maximum > q.options.length)
    )
      ctx.addIssue({ code: "custom", message: "Invalid selection range" });
  });
const questions = z
  .array(question)
  .max(100)
  .refine(
    (q) => new Set(q.map((x) => x.id)).size === q.length,
    "Duplicate question IDs",
  );
// A single team-owned extension to match scouting, not a shareable form.
export const postMatchDefinition = z
  .object({
    id: z.literal("post-match"),
    questions: z
      .array(question)
      .max(5)
      .refine(
        (items) =>
          new Set(items.map((item) => item.id)).size === items.length &&
          items.every((item) => item.kind !== "Photo"),
        "Use up to five unique non-photo questions",
      ),
  })
  .strict();
export const postMatchSubmission = z
  .object({
    revision: z.string().uuid(),
    answers: z.record(
      id,
      z.union([text, z.number().int(), z.array(id).max(50)]),
    ),
  })
  .strict();
export type PostMatchDefinition = z.infer<typeof postMatchDefinition>;
export type PostMatchSubmission = z.infer<typeof postMatchSubmission>;

export function validPostMatchAnswers(
  definition: PostMatchDefinition,
  submission: PostMatchSubmission,
) {
  return validAnswers(definition.questions, submission.answers, "post-match");
}

// Collection sends only answers and a captured definition revision; the server
// derives the original questions, scouter and receipt time.
export const formSubmissionSchema = z
  .object({
    id: z.string().uuid(),
    revision: z.string().uuid(),
    tournamentKey: id,
    team: z.number().int().positive().nullable(),
    match: id.nullable(),
    alliance: z.enum(["red", "blue"]).nullable(),
    answers: z.record(
      id,
      z.union([
        text,
        z.number(),
        z.array(z.string().max(900000)).max(50),
        z.null(),
      ]),
    ),
  })
  .strict();

export function validFormAnswers(
  definition: { questions: z.infer<typeof question>[] },
  answers: z.infer<typeof formSubmissionSchema>["answers"],
) {
  return validAnswers(definition.questions, answers, "submission");
}

const slots = z.record(z.string().max(128), z.array(id).max(100));
const shift = z
  .object({
    id,
    name: z.string().max(200),
    level: z.enum(["qualification", "elimination"]),
    start: z.number().int().positive(),
    end: z.number().int().positive(),
    slots,
  })
  .strict()
  .refine((s) => s.end >= s.start, "Invalid shift range");
export const formResponseSchema = z
  .object({
    id,
    formId: id,
    version: z.number().int().positive(),
    // Absent on historical responses; never infer an event for old pit data.
    tournamentKey: id.optional(),
    team: z.number().int().positive().nullable(),
    match: id.nullable(),
    alliance: z.enum(["red", "blue"]).nullable(),
    scouter: z.string().max(200),
    receivedAt: z.iso.datetime(),
    answers: z.record(
      id,
      z.union([
        text,
        z.number(),
        z.array(z.string().max(900000)).max(50),
        z.null(),
      ]),
    ),
    voided: z.boolean().optional(),
    questions,
  })
  .strict();
export const formSchema = z
  .object({
    id,
    name: z.string().trim().min(1),
    description: z.string(),
    target: z.enum(["team", "match", "alliance"]),
    owner: z.string().max(200),
    questions,
    version: z.number().int().nonnegative(),
    acceptResponses: z.boolean(),
    committed: z.boolean(),
    responses: z.array(formResponseSchema),
    eligibleScouterIds: z.array(id).max(1000).optional(),
    assignments: slots,
    shifts: z.array(shift).max(200),
    local: z.boolean().optional(),
  })
  .strict()
  .superRefine((f, c) => {
    if (f.acceptResponses && (!f.committed || !f.questions.length))
      c.addIssue({
        code: "custom",
        message: "Save a definition before opening intake",
      });
    if (f.responses.some((r) => r.formId !== f.id || r.version > f.version))
      c.addIssue({ code: "custom", message: "Invalid response version" });
    if (new Set(f.responses.map((r) => r.id)).size !== f.responses.length)
      c.addIssue({ code: "custom", message: "Duplicate responses" });
    for (const s of f.shifts) {
      const people = Object.values(s.slots).flat();
      if (new Set(people).size !== people.length)
        c.addIssue({
          code: "custom",
          message: "A scouter cannot occupy multiple stations",
        });
    }
  });
const coordinate = z.number().min(0).max(1);
const stroke = z
  .object({
    id,
    color: z.string().regex(/^#[0-9a-fA-F]{3,8}$/),
    width: z.number().positive().max(100),
    points: z.array(z.tuple([coordinate, coordinate])).max(5000),
  })
  .strict();
const board = z.array(stroke).max(500);
const phases = z
  .object({
    auto: board,
    teleop: board,
    endgame: board,
    transition: board.optional(),
    inactive: board.optional(),
    active: board.optional(),
  })
  .strict();
const markers = z
  .array(
    z
      .object({
        team: z.number().int().positive(),
        x: coordinate,
        y: coordinate,
      })
      .strict(),
  )
  .max(6);
export const strategySchema = z
  .object({
    id,
    eventId: id,
    matchKey: id.nullable(),
    label: z.string().trim().min(1).max(200),
    private: z.boolean(),
    participants: z.array(z.number().int().positive()).max(6),
    notes: z.record(z.string().max(128), text),
    boards: phases,
    markers: z
      .object({
        auto: markers.optional(),
        transition: markers.optional(),
        inactive: markers.optional(),
        active: markers.optional(),
        teleop: markers.optional(),
        endgame: markers.optional(),
      })
      .strict()
      .optional(),
    updatedAt: z.iso.datetime(),
  })
  .strict()
  .superRefine((p, c) => {
    if (new Set(p.participants).size !== p.participants.length)
      c.addIssue({ code: "custom", message: "Duplicate participants" });
    if (
      Object.values(p.markers ?? {})
        .flat()
        .some((m) => !p.participants.includes(m.team))
    )
      c.addIssue({
        code: "custom",
        message: "Marker must belong to a participant",
      });
  });
export const templateSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(80),
    target: z.enum(["team", "match", "alliance"]),
    creator: z.string().max(200),
    version: z.number().int().nonnegative(),
    questions: questions.min(1),
  })
  .strict();
const rosterNumber = z.number().int().positive().safe();
const rosterOrder = z
  .array(rosterNumber)
  .max(300)
  .refine((teams) => new Set(teams).size === teams.length, "Duplicate teams");
const draftActionSchema = z.union([
  z
    .object({ team: rosterNumber, slot: z.enum(["crossed", "declined"]) })
    .strict(),
  z
    .object({
      slot: z.enum(["skip-first", "skip-second", "skip-third"]),
      alliance: z.number().int().min(1).max(8),
    })
    .strict(),
  z
    .object({
      team: rosterNumber,
      slot: z.enum(["captain", "first", "second", "third"]),
      alliance: z.number().int().min(1).max(8),
    })
    .strict(),
]);
export const liveDraftSchema = z
  .object({
    id,
    eventId: id,
    baseline: rosterOrder,
    actions: z.array(draftActionSchema).max(300),
    format: z.enum(["serpentine", "frc-sequential"]).optional(),
    qualificationOrder: rosterOrder.optional(),
    allianceCount: z.number().int().min(1).max(8).optional(),
    fourTeamAlliances: z.boolean().optional(),
    allowDeclinedCaptains: z.boolean().optional(),
    backups: z
      .object({
        first: rosterOrder.pipe(z.array(rosterNumber).max(6)),
        second: rosterOrder.pipe(z.array(rosterNumber).max(6)),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((plan, ctx) => {
    const used = new Set<number>(),
      declined = new Set<number>(),
      eligibleDeclined = new Set<number>(),
      slots = new Set<string>(),
      captains = new Map<number, number>();
    const forward = Array.from(
      { length: plan.allianceCount ?? 8 },
      (_, i) => i + 1,
    );
    const turns = [
      ...(plan.format === "frc-sequential"
        ? forward.flatMap((n) => [n + ":captain", n + ":first"])
        : [
            ...forward.map((n) => n + ":captain"),
            ...forward.map((n) => n + ":first"),
          ]),
      ...[...forward].reverse().map((n) => n + ":second"),
      ...(plan.fourTeamAlliances ? forward.map((n) => n + ":third") : []),
    ];
    const order =
      plan.format === "frc-sequential" ? plan.qualificationOrder : undefined;
    const candidates = () =>
      (order ?? [])
        .filter(
          (n) => !used.has(n) && (!declined.has(n) || eligibleDeclined.has(n)),
        )
        .slice(0, forward.length - captains.size);
    for (const action of plan.actions) {
      const slot =
        action.slot === "skip-first"
          ? "first"
          : action.slot === "skip-second"
            ? "second"
            : action.slot === "skip-third"
              ? "third"
              : action.slot;
      const key = "alliance" in action ? action.alliance + ":" + slot : null;
      const team = "team" in action ? action.team : null;
      if (
        (team !== null &&
          (used.has(team) ||
            (declined.has(team) &&
              !(
                action.slot === "captain" &&
                (order?.length
                  ? eligibleDeclined.has(team)
                  : plan.allowDeclinedCaptains)
              )))) ||
        ("alliance" in action &&
          (!forward.includes(action.alliance) ||
            (key !== null && slots.has(key)) ||
            (plan.format !== undefined && key !== turns[slots.size]) ||
            (slot !== "captain" && !slots.has(action.alliance + ":captain")) ||
            (slot === "second" && !slots.has(action.alliance + ":first")) ||
            (slot === "third" &&
              (!plan.fourTeamAlliances ||
                !slots.has(action.alliance + ":second"))) ||
            (order?.length &&
              team !== null &&
              (slot === "captain"
                ? candidates()[0] !== team
                : order.indexOf(team) <=
                  order.indexOf(captains.get(action.alliance) ?? -1)))))
      ) {
        ctx.addIssue({
          code: "custom",
          message: "Invalid draft action sequence",
        });
        return;
      }
      if (team !== null) {
        if (action.slot === "declined") {
          if (candidates().includes(team)) eligibleDeclined.add(team);
          declined.add(team);
        } else {
          used.add(team);
          if (action.slot === "captain") captains.set(action.alliance, team);
        }
      }
      if (key) slots.add(key);
    }
  });
export const partnerMergeProposalSchema = z
  .object({
    id: z.string().uuid(),
    eventId: id,
    recipientTeam: rosterNumber,
    name: z.string().trim().min(1).max(100),
    teams: rosterOrder.min(1),
  })
  .strict();
export const partnerMergeApprovalSchema = z
  .object({
    revision: id,
    teams: rosterOrder.min(1),
    name: z.string().trim().min(1).max(100),
  })
  .strict();
export type LiveDraftDocument = z.infer<typeof liveDraftSchema>;
export type PartnerMergeProposal = z.infer<typeof partnerMergeProposalSchema>;
export type PartnerMergeApproval = z.infer<typeof partnerMergeApprovalSchema>;

const watchGroupSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(40),
    color: z.enum(["purple", "cyan", "yellow", "green", "orange", "pink"]),
    teams: rosterOrder.min(1),
  })
  .strict();
export const watchGroupsSchema = z
  .object({
    id,
    eventId: id,
    groups: z
      .array(watchGroupSchema)
      .max(12)
      .refine(
        (groups) =>
          new Set(groups.map((group) => group.id)).size === groups.length &&
          new Set(groups.map((group) => group.name.toLowerCase())).size ===
            groups.length,
        "Watch groups must have unique names and identifiers",
      ),
  })
  .strict();
const briefText = z.string().max(2000);
export const matchBriefSchema = z
  .object({
    id,
    eventId: id,
    matchKey: id,
    brief: z
      .object({
        priority: briefText,
        deadline: briefText,
        autonomous: briefText,
        teleop: briefText,
        endgame: briefText,
        contingency: briefText,
        opposition: briefText,
        roles: z
          .record(z.string().regex(/^\d+$/), briefText)
          .refine((roles) => Object.keys(roles).length <= 3),
        checks: z
          .array(z.number().int().min(0).max(4))
          .max(5)
          .refine((c) => new Set(c).size === c.length),
        confirmed: z.boolean(),
      })
      .strict()
      .refine((brief) => !brief.confirmed || brief.checks.length === 5),
  })
  .strict();

const picklistNoteColumn = z
  .object({ id: z.string().uuid(), name: z.string().trim().min(1).max(60) })
  .strict();
const picklistCell = z.string().regex(/^[1-9]\d{0,9}:[0-9a-f-]{36}$/i);
const picklistLease = z
  .object({
    clientId: z.string().uuid(),
    actor: z.string().max(64),
    editor: z.string().max(100),
    expiresAt: z.number().int().nonnegative(),
  })
  .strict();
export const picklistAccessLevel = z.enum(["edit", "view", "none"]);
export const picklistPermissionsSchema = z
  .object({
    leads: picklistAccessLevel,
    members: picklistAccessLevel,
    users: z
      .array(
        z
          .object({
            id: z.string().min(1).max(256),
            access: picklistAccessLevel,
          })
          .strict(),
      )
      .max(1000)
      .refine((users) => new Set(users.map((u) => u.id)).size === users.length),
  })
  .strict();
export type PicklistPermissions = z.infer<typeof picklistPermissionsSchema>;
export const picklistWorkspaceSchema = z
  .object({
    id,
    eventId: id,
    listId: id,
    name: z.string().trim().min(1).max(100),
    mode: z.enum(["manual", "weighted"]),
    teams: rosterOrder,
    removedTeams: rosterOrder.optional(),
    columns: z
      .array(z.string().min(1).max(120))
      .max(40)
      .refine((a) => new Set(a).size === a.length),
    columnOrder: z
      .array(z.string().min(1).max(120))
      .max(50)
      .refine((a) => new Set(a).size === a.length)
      .optional(),
    noteColumns: z
      .array(picklistNoteColumn)
      .max(8)
      .refine((a) => new Set(a.map((c) => c.id)).size === a.length),
    notes: z.record(picklistCell, z.string().max(500)),
    pinned: rosterOrder,
    assessments: z.record(
      z.string().regex(/^[1-9]\d{0,9}$/),
      z
        .object({
          tier: z.enum(["", "S", "A", "B", "C", "D"]),
          dnpReason: z.string().max(500),
        })
        .strict(),
    ),
    criteria: z
      .array(
        z
          .object({
            metric: z.string().min(1).max(120),
            weight: z.number().min(-10).max(10),
          })
          .strict(),
      )
      .max(12)
      .refine((a) => new Set(a.map((c) => c.metric)).size === a.length),
    layouts: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(60),
            columns: z.array(z.string().min(1).max(120)).max(40),
          })
          .strict(),
      )
      .max(12),
    leases: z.record(picklistCell, picklistLease),
    clientId: z.string().uuid(),
    change: z.enum(["edit", "lease", "restore"]),
    restoreRevision: z.string().uuid().optional(),
    permissions: picklistPermissionsSchema.optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const teams = new Set(v.teams),
      columns = new Set(v.noteColumns.map((c) => c.id));
    const validCell = (key: string) => {
      const [team, column] = key.split(":");
      return teams.has(Number(team)) && columns.has(column);
    };
    if (
      v.id !== v.eventId + ":" + v.listId ||
      v.pinned.some((n) => !teams.has(n)) ||
      v.removedTeams?.some((n) => !teams.has(n)) ||
      v.columnOrder?.some(
        (id) =>
          id !== "pick-score" &&
          id !== "record" &&
          !v.columns.includes(id) &&
          !columns.has(id),
      ) ||
      Object.keys(v.assessments).some((n) => !teams.has(Number(n))) ||
      [...Object.keys(v.notes), ...Object.keys(v.leases)].some(
        (k) => !validCell(k),
      ) ||
      Object.keys(v.leases).length > 40 ||
      (v.change === "restore") !== !!v.restoreRevision
    )
      ctx.addIssue({ code: "custom", message: "Invalid picklist workspace" });
  });
export type PicklistWorkspaceDocument = z.infer<typeof picklistWorkspaceSchema>;

export const resourceSchemas = {
  forms: formSchema,
  templates: templateSchema,
  strategies: strategySchema,
  "post-match": postMatchDefinition,
  "live-drafts": liveDraftSchema,
  "watch-groups": watchGroupsSchema,
  "match-briefs": matchBriefSchema,
  "picklist-workspaces": picklistWorkspaceSchema,
};
export const kindSchema = z.enum([
  "forms",
  "templates",
  "strategies",
  "post-match",
  "live-drafts",
  "watch-groups",
  "match-briefs",
  "picklist-workspaces",
]);

export type DashboardForm = z.infer<typeof formSchema>;
export type DashboardTemplate = z.infer<typeof templateSchema>;
export type DashboardStrategy = z.infer<typeof strategySchema>;

export const overviewStatisticsSchema = z.object({
  team: z.number().int().positive(),
  tournamentKey: id,
  rawLovatScore: z.number().nullable(),
  adjustedLovatScore: z.number().nullable(),
  opr: z.number().nullable(),
  averageTotal: z.number().nullable(),
  averageAuto: z.number().nullable(),
  averageTeleop: z.number().nullable(),
  epa: z.number().nullable(),
  xp: z.number().nullable(),
  xpMethod: z.literal("recent-three-adjusted-50-30-20-v1"),
  provisionalXP: z.literal(true),
});

export const allianceNotesSchema = z.object({
  matchKey: z.string(),
  alliance: z.enum(["RED", "BLUE"]),
  teams: z.array(z.number().int().positive()).length(3),
  revision: z.string(),
  notes: z.record(z.string(), z.string().max(10000)),
});
export const metricRankingsSchema = z.object({
  metrics: z.record(
    z.string(),
    z.array(
      z.object({
        team: z.number().int().positive(),
        name: z.string(),
        value: z.number(),
        rank: z.number().int().positive(),
      }),
    ),
  ),
});

export { formRatingMetrics, type CustomRatingMetric } from "@lovat/forms";
export const customMetricIdSchema = z.tuple([
  id,
  z.number().int().positive(),
  id,
  z.number().int(),
  z.number().int(),
  z.enum(["team", "match"]),
]);
export const customMetricWeightsSchema = z
  .array(
    z
      .object({
        id: z.string().min(1).max(512),
        weight: z.number().min(0).max(10),
      })
      .strict(),
  )
  .max(8)
  .refine(
    (items) => new Set(items.map((item) => item.id)).size === items.length,
    "Duplicate custom metrics",
  );
