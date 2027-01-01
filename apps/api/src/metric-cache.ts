import { createHash } from "node:crypto";
import {
  metricResultSchema,
  type AnalysisRequest,
  type AnalysisResponse,
} from "@lovat/api";
import type { GamePack } from "@lovat/analysis";
import { z } from "zod";
import type { AccessScope } from "./auth.js";

type Snapshot = {
  epoch: string;
  revisions: readonly (string | null)[];
};
type Write = { key: string; value: string };

export interface MetricCacheStore {
  snapshot(teams: readonly number[]): Promise<Snapshot>;
  read(
    teams: readonly number[],
    snapshot: Snapshot,
    keys: readonly string[],
  ): Promise<(string | null)[] | null>;
  publish(
    teams: readonly number[],
    snapshot: Snapshot,
    entries: readonly Write[],
  ): Promise<boolean>;
}

const metricEntry = z.object({
  result: metricResultSchema,
  timeline: z
    .array(
      z.object({
        matchKey: z.string(),
        tournamentKey: z.string(),
        metric: metricResultSchema,
      }),
    )
    .optional(),
});
type MetricEntry = z.infer<typeof metricEntry>;
type Entry = { team: number; metric: string; version: number; key: string };

const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const compareNumbers = (a: number, b: number) => a - b;
const unique = <T>(values: readonly T[]) => [...new Set(values)];
const maxEntries = 512;
const entryBytes = 64 * 1024;

function assemble(
  request: AnalysisRequest,
  teams: readonly number[],
  metrics: readonly string[],
  entries: ReadonlyMap<number, Map<string, MetricEntry>>,
): AnalysisResponse | null {
  const response: AnalysisResponse = { season: request.season, teams: {} };
  for (const team of teams) {
    const parts = metrics.map((id) => entries.get(team)?.get(id));
    if (parts.some((part) => !part)) return null;
    const present = parts as MetricEntry[];
    const timeline = present[0]?.timeline?.map(
      ({ matchKey, tournamentKey }) => ({
        matchKey,
        tournamentKey,
        metrics: {} as Record<string, MetricEntry["result"]>,
      }),
    );
    for (const [index, part] of present.entries()) {
      if (!request.timeline) break;
      if (
        !timeline ||
        !part.timeline ||
        timeline.length !== part.timeline.length
      )
        return null;
      for (const [position, item] of part.timeline.entries()) {
        const match = timeline[position];
        if (
          match.matchKey !== item.matchKey ||
          match.tournamentKey !== item.tournamentKey
        )
          return null;
        match.metrics[metrics[index]] = item.metric;
      }
    }
    response.teams[String(team)] = {
      metrics: Object.fromEntries(
        metrics.map((id, index) => [id, present[index].result]),
      ),
      ...(request.timeline && { timeline }),
    };
  }
  return response;
}

export type MetricCacheObservation = {
  hits: number;
  misses: number;
  stored: number;
};

export function createMetricCache(
  store: MetricCacheStore,
  game: GamePack,
  observe?: (event: MetricCacheObservation) => void,
) {
  const fingerprints = new Map<string, string>();
  const formula = (id: string) => {
    let result = fingerprints.get(id);
    if (!result) {
      result = hash(
        game.metrics
          .resolve([id])
          .map(({ metadata }) => [metadata.id, metadata.version])
          .sort(([a], [b]) => String(a).localeCompare(String(b))),
      );
      fingerprints.set(id, result);
    }
    return result;
  };

  return async (
    scope: AccessScope,
    request: AnalysisRequest,
    compute: (selection: AnalysisRequest) => Promise<AnalysisResponse>,
  ): Promise<AnalysisResponse> => {
    const teams = unique(request.teams).sort(compareNumbers);
    const metrics = unique(
      request.metrics.map((id) => game.metrics.get(id).metadata.id),
    );
    if (teams.length * metrics.length > maxEntries) return compute(request);
    const dependencies = [0, ...teams];
    const context = hash([
      "event-robot-identity:v2",
      game.descriptor.id,
      game.descriptor.version,
      request.season,
      request.timeline,
      scope.userId,
      scope.teamNumber,
      scope.role,
      scope.sources.teams.mode,
      unique(scope.sources.teams.items).sort(compareNumbers),
      scope.sources.tournaments.mode,
      unique(scope.sources.tournaments.items).sort(),
      request.matchKeys ? unique(request.matchKeys).sort() : null,
      request.reliability ? unique(request.reliability).sort() : null,
    ]);

    let snapshot: Snapshot;
    let cached: (string | null)[] | null;
    let keys: Entry[];
    try {
      snapshot = await store.snapshot(dependencies);
      if (
        snapshot.revisions.length !== dependencies.length ||
        snapshot.revisions.some((revision) => revision === null)
      )
        return compute(request);
      keys = teams.flatMap((team, index) =>
        metrics.map((metric) => ({
          team,
          metric,
          version: game.metrics.get(metric).metadata.version,
          key: hash([
            context,
            team,
            metric,
            formula(metric),
            snapshot.epoch,
            snapshot.revisions[0],
            snapshot.revisions[index + 1],
          ]),
        })),
      );
      cached = await store.read(
        dependencies,
        snapshot,
        keys.map((entry) => entry.key),
      );
      if (!cached || cached.length !== keys.length) return compute(request);
    } catch {
      return compute(request);
    }

    const results = new Map(
      teams.map((team) => [team, new Map<string, MetricEntry>()]),
    );
    for (const [index, item] of keys.entries()) {
      const payload = cached[index];
      if (!payload || Buffer.byteLength(payload) > entryBytes) continue;
      try {
        const parsed = metricEntry.safeParse(JSON.parse(payload));
        if (
          parsed.success &&
          parsed.data.result.version === item.version &&
          Boolean(parsed.data.timeline) === request.timeline
        ) {
          results.get(item.team)!.set(item.metric, parsed.data);
        }
      } catch {
        // Corrupt entries are treated as misses.
      }
    }

    const hits = [...results.values()].reduce(
      (count, team) => count + team.size,
      0,
    );
    const misses = keys.length - hits;

    // A team appears in exactly one calculation batch, so its report facts are
    // prepared once even when only part of its requested metrics are cached.
    const batches = new Map<string, { teams: number[]; metrics: string[] }>();
    for (const team of teams) {
      const missing = metrics.filter((id) => !results.get(team)!.has(id));
      if (!missing.length) continue;
      const signature = JSON.stringify(missing);
      const batch = batches.get(signature) ?? { teams: [], metrics: missing };
      batch.teams.push(team);
      batches.set(signature, batch);
    }
    const computed = new Map<number, Set<string>>();
    for (const batch of batches.values()) {
      const fresh = await compute({ ...request, ...batch });
      for (const team of batch.teams) {
        computed.set(team, new Set(batch.metrics));
        const part = fresh.teams[String(team)];
        if (!part) return compute(request);
        for (const id of batch.metrics) {
          const result = part.metrics[id];
          if (!result || (request.timeline && !part.timeline))
            return compute(request);
          results.get(team)!.set(id, {
            result,
            ...(request.timeline && {
              timeline: part.timeline!.map(
                ({ matchKey, tournamentKey, metrics }) => ({
                  matchKey,
                  tournamentKey,
                  metric: metrics[id],
                }),
              ),
            }),
          });
        }
      }
    }
    const response = assemble(request, teams, metrics, results);
    if (!response) return compute(request);
    if (!batches.size) {
      observe?.({ hits, misses, stored: 0 });
      return response;
    }

    // Validate the entire input revision after combining cached and fresh
    // values. A racing change discards the mixed result and reads the database.
    let remainingBytes = 2 * 1024 * 1024;
    const writes = keys.flatMap((item) => {
      if (!computed.get(item.team)?.has(item.metric)) return [];
      const value = JSON.stringify(results.get(item.team)!.get(item.metric));
      const bytes = Buffer.byteLength(value);
      if (bytes > entryBytes || bytes > remainingBytes) return [];
      remainingBytes -= bytes;
      return [{ key: item.key, value }];
    });
    try {
      if (await store.publish(dependencies, snapshot, writes)) {
        observe?.({ hits, misses, stored: writes.length });
        return response;
      }
    } catch {
      // Fall back to a fresh read on Redis failure or invalidation.
    }
    return compute(request);
  };
}
