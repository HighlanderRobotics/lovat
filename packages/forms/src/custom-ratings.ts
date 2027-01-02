import { formResponseInEvent } from "./event-scope.js";

export interface RatingSample {
  key: string;
  value: number;
  observations: number;
  receivedAt?: string;
}
export interface RatingSummary {
  mean: number;
  observations: number;
  matches: number;
  samples?: RatingSample[];
}
export interface CustomRatingMetric {
  id: string;
  label: string;
  formId: string;
  formName: string;
  questionId: string;
  questionTitle: string;
  version: number;
  target: "team" | "match";
  minimum: number;
  maximum: number;
  teams: Map<number, RatingSummary>;
}
interface RatingForm {
  id: string;
  name: string;
  target: string;
  version: number;
  local?: boolean;
  committed: boolean;
  responses: readonly {
    id: string;
    formId: string;
    version: number;
    team: number | null;
    match: string | null;
    alliance: string | null;
    tournamentKey?: string;
    receivedAt?: string;
    voided?: boolean;
    answers: Readonly<Record<string, unknown>>;
    questions: readonly {
      id: string;
      title: string;
      kind: string;
      minimum: number;
      maximum: number;
    }[];
  }[];
}
type MetricSamples = Omit<CustomRatingMetric, "teams"> & {
  teams: Map<
    number,
    Map<string, { sum: number; count: number; receivedAt?: string }>
  >;
};
export interface RatingScope {
  event: string;
  teams: ReadonlySet<number>;
  matches: ReadonlyMap<string, ReadonlySet<number>>;
}
/** The owner is scoped before calling. Pit records require a captured event;
 * match records additionally require exact scheduled team/match membership.
 * Averages balance multiple observations within one match; absent answers are not zero. */
export function formRatingMetrics(
  scope: RatingScope,
  forms: readonly RatingForm[],
  includeSamples = false,
) {
  const metrics = new Map<string, MetricSamples>();
  const seenForms = new Set<string>();
  for (const form of forms) {
    if (
      seenForms.has(form.id) ||
      !form.committed ||
      form.local ||
      (form.target !== "match" && form.target !== "team") ||
      !Array.isArray(form.responses)
    )
      continue;
    seenForms.add(form.id);
    const target = form.target;
    const seen = new Set<string>();
    for (const response of form.responses) {
      if (
        response.formId !== form.id ||
        response.voided ||
        response.alliance !== null ||
        !response.team ||
        !scope.teams.has(response.team) ||
        !formResponseInEvent(response, scope.event) ||
        (target === "team"
          ? response.match !== null
          : !response.match ||
            !scope.matches.get(response.match)?.has(response.team)) ||
        !Number.isInteger(response.version) ||
        response.version < 1 ||
        response.version > form.version ||
        seen.has(response.id) ||
        !response.answers ||
        !Array.isArray(response.questions)
      )
        continue;
      seen.add(response.id);
      for (const question of response.questions) {
        const { id, title, kind, minimum, maximum } = question;
        const answer = response.answers[id];
        if (
          kind !== "Rating" ||
          !Number.isInteger(minimum) ||
          !Number.isInteger(maximum) ||
          minimum >= maximum ||
          typeof answer !== "number" ||
          !Number.isInteger(answer) ||
          answer < minimum ||
          answer > maximum
        )
          continue;
        const key = JSON.stringify([
          form.id,
          response.version,
          id,
          minimum,
          maximum,
          target,
        ]);
        const label = `${form.name} · ${title} (v${response.version}, ${minimum}–${maximum})`;
        let metric = metrics.get(key);
        if (!metric) {
          metric = {
            id: key,
            label,
            formId: form.id,
            formName: form.name,
            questionId: id,
            questionTitle: title,
            version: response.version,
            target,
            minimum,
            maximum,
            teams: new Map(),
          };
          metrics.set(key, metric);
        }
        // A captured revision should have a single title; malformed legacy data
        // cannot be interpreted as the same question.
        if (metric.label !== label) continue;
        let samples = metric.teams.get(response.team);
        if (!samples) {
          samples = new Map();
          metric.teams.set(response.team, samples);
        }
        const group = target === "team" ? response.id : response.match!;
        const sample = samples.get(group) ?? {
          sum: 0,
          count: 0,
          receivedAt: response.receivedAt,
        };
        sample.sum += answer;
        sample.count++;
        samples.set(group, sample);
      }
    }
  }
  return [...metrics.values()]
    .map(({ teams, ...metric }): CustomRatingMetric => ({
      ...metric,
      teams: new Map(
        [...teams].map(([team, samples]) => {
          const values = [...samples.values()];
          return [
            team,
            {
              mean:
                values.reduce(
                  (sum, value) => sum + value.sum / value.count,
                  0,
                ) / values.length,
              observations: values.reduce((sum, value) => sum + value.count, 0),
              matches: metric.target === "match" ? values.length : 0,
              ...(includeSamples
                ? {
                    samples: [...samples].map(([key, sample]) => ({
                      key,
                      value: sample.sum / sample.count,
                      observations: sample.count,
                      ...(sample.receivedAt
                        ? { receivedAt: sample.receivedAt }
                        : {}),
                    })),
                  }
                : {}),
            },
          ];
        }),
      ),
    }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}
