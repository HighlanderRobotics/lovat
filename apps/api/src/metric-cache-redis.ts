import type { MetricCacheStore } from "./metric-cache.js";

type Eval = (
  script: string,
  keys: string[],
  args: string[],
) => Promise<unknown>;

const redisScript = `
local operation = ARGV[1]
local missingRevision = string.sub(operation, -1) == "0" and "0" or false
if missingRevision then operation = string.sub(operation, 1, -2) end
local function revision(key)
  return redis.call("GET", key) or missingRevision
end
local count = tonumber(ARGV[2])
local epoch = string.match(redis.call("INFO", "server"), "run_id:([0-9a-f]+)")
if not epoch then return false end
if operation == "snapshot" then
  local result = {epoch}
  for i=1,count do result[i+1] = revision(KEYS[i]) end
  return result
end
if epoch ~= ARGV[3] then return false end
for i=1,count do
  if revision(KEYS[i]) ~= ARGV[i+3] then return false end
end
if operation == "read" then
  local result = {}
  local bytes = 0
  for i=count+1,#KEYS do
    local value = redis.call("GET", KEYS[i])
    if value then
      bytes = bytes + #value
      if bytes > 2097152 then return false end
    end
    result[i-count] = value or false
  end
  return result
end
for i=count+1,#KEYS do
  redis.call("SET", KEYS[i], ARGV[i+3], "EX", 300)
end
return 1
`;

export function createRedisMetricStore(
  evaluate: Eval,
  prefix: string,
  allowMissingRevisionWithDurableGuard = false,
): MetricCacheStore {
  const operation = (name: string) =>
    allowMissingRevisionWithDurableGuard ? name + "0" : name;
  const revisions = (teams: readonly number[]) =>
    teams.map((team) => prefix + "revision:" + team);
  const cacheKey = (id: string) => prefix + "metric:v1:" + id;
  return {
    async snapshot(teams) {
      const row = await evaluate(redisScript, revisions(teams), [
        operation("snapshot"),
        String(teams.length),
      ]);
      if (!Array.isArray(row) || typeof row[0] !== "string")
        throw new Error("Missing Redis epoch");
      return {
        epoch: row[0],
        revisions: row
          .slice(1)
          .map((revision) =>
            typeof revision === "string" && /^(0|[1-9]\d*)$/.test(revision)
              ? revision
              : null,
          ),
      };
    },
    async read(teams, snapshot, ids) {
      const row = await evaluate(
        redisScript,
        [...revisions(teams), ...ids.map(cacheKey)],
        [
          operation("read"),
          String(teams.length),
          snapshot.epoch,
          ...snapshot.revisions.map((v) => v ?? ""),
        ],
      );
      return Array.isArray(row)
        ? row.map((value) => (typeof value === "string" ? value : null))
        : null;
    },
    async publish(teams, snapshot, entries) {
      return (
        (await evaluate(
          redisScript,
          [...revisions(teams), ...entries.map((entry) => cacheKey(entry.key))],
          [
            operation("publish"),
            String(teams.length),
            snapshot.epoch,
            ...snapshot.revisions.map((v) => v ?? ""),
            ...entries.map((entry) => entry.value),
          ],
        )) === 1
      );
    },
  };
}

/** Compare Redis against committed revisions after an atomic read or publish. */
export function guardMetricStore(
  store: MetricCacheStore,
  revisions: (teams: readonly number[]) => Promise<readonly string[]>,
): MetricCacheStore {
  const current = async (
    teams: readonly number[],
    snapshot: Awaited<ReturnType<MetricCacheStore["snapshot"]>>,
  ) => {
    const durable = await revisions(teams);
    return (
      durable.length === snapshot.revisions.length &&
      durable.every((revision, index) => revision === snapshot.revisions[index])
    );
  };
  return {
    snapshot: (teams) => store.snapshot(teams),
    async read(teams, snapshot, keys) {
      const rows = await store.read(teams, snapshot, keys);
      return rows && (await current(teams, snapshot)) ? rows : null;
    },
    async publish(teams, snapshot, entries) {
      if (!(await current(teams, snapshot))) return false;
      return (
        (await store.publish(teams, snapshot, entries)) &&
        (await current(teams, snapshot))
      );
    },
  };
}
