import { z } from "zod";

const id = z.string().min(1).max(128);
const text = z.string().max(10000);
const option = z
  .object({ id, label: z.string().trim().min(1), hint: text })
  .strict();
export const question = z
  .object({
    id,
    kind: z.enum([
      "Rating",
      "Photo",
      "Single select",
      "Multiple Select",
      "Short Answer Text",
    ]),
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
  const { answers } = submission;
  if (
    Object.keys(answers).some(
      (key) => !definition.questions.some((q) => q.id === key),
    )
  )
    return false;
  return definition.questions.every((q) => {
    const a = answers[q.id];
    if (a === undefined) return !q.required;
    if (q.kind === "Short Answer Text")
      return typeof a === "string" && (!q.required || !!a.trim());
    if (q.kind === "Rating")
      return (
        typeof a === "number" &&
        Number.isInteger(a) &&
        a >= q.minimum &&
        a <= q.maximum
      );
    if (q.kind === "Single select")
      return typeof a === "string" && q.options.some((o) => o.id === a);
    return (
      q.kind === "Multiple Select" &&
      Array.isArray(a) &&
      a.length >= Math.max(q.required ? 1 : 0, q.minimum) &&
      a.length <= q.maximum &&
      new Set(a).size === a.length &&
      a.every((value) => q.options.some((o) => o.id === value))
    );
  });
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
  if (
    Object.keys(answers).some(
      (key) => !definition.questions.some((q) => q.id === key),
    )
  )
    return false;
  return definition.questions.every((q) => {
    const a = answers[q.id];
    if (a == null) return !q.required;
    if (q.kind === "Photo")
      return (
        Array.isArray(a) &&
        a.length >= (q.required ? 1 : 0) &&
        a.length <= q.maxPhotos &&
        a.every(
          (photo) =>
            photo.length <= 900000 &&
            (/^lovat-photo:forms\/\d+\/(?:[a-f0-9]{64}\/){4}\d+\/[a-f0-9]{64}$/i.test(
              photo,
            ) ||
              /^data:image\/(jpeg|png|webp);base64,[a-z\d+/]+={0,2}$/i.test(
                photo,
              )),
        )
      );
    return validPostMatchAnswers(
      { id: "post-match", questions: [q] },
      { revision: "", answers: { [q.id]: a } },
    );
  });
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
export const resourceSchemas = {
  forms: formSchema,
  templates: templateSchema,
  strategies: strategySchema,
  "post-match": postMatchDefinition,
};
export const kindSchema = z.enum([
  "forms",
  "templates",
  "strategies",
  "post-match",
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
