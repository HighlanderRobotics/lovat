export interface RevisionSnapshot {
  generation: string;
  revisions: readonly string[];
}

export function durableRevision(snapshot: RevisionSnapshot, index: number) {
  return snapshot.revisions[index]?.split(":", 1)[0];
}

export interface RevisionCache {
  snapshot(scopes: readonly string[]): Promise<RevisionSnapshot | null>;
  read(
    scopes: readonly string[],
    snapshot: RevisionSnapshot,
    key: string,
  ): Promise<string | null>;
  publish(
    scopes: readonly string[],
    snapshot: RevisionSnapshot,
    key: string,
    payload: string,
    ttl: number,
  ): Promise<boolean>;
  current(
    scopes: readonly string[],
    snapshot: RevisionSnapshot,
  ): Promise<boolean>;
  fence(scopes: readonly string[], owner: string): Promise<boolean>;
  finish(
    scopes: readonly string[],
    owner: string,
    committed: readonly string[],
  ): Promise<boolean>;
  reconcile(
    scopes: readonly string[],
    owner: string,
    committed: readonly string[],
  ): Promise<boolean>;
}

export type EvalRedis = (
  script: string,
  keys: string[],
  args: string[],
) => Promise<unknown>;

const script = `
local epoch = string.match(redis.call("INFO","server"), "run_id:([0-9a-f]+)")
if not epoch then return false end
local operation, count = ARGV[1], tonumber(ARGV[2])
local function state(i)
  return redis.call("GET", KEYS[i])
end
local function revision(i)
  local value = state(i)
  if not value then return nil end
  return string.match(value, "^" .. epoch .. ":r(%d+:[%w_-]+)$")
end
local function pending(owner)
  return epoch .. ":p" .. owner
end
if operation == "snapshot" then
  local vector = {epoch}
  for i = 1, count do
    local value = revision(i)
    if not value then return false end
    vector[i+1] = value
  end
  return vector
end
if operation == "fence" or operation == "reconcile" then
  local owner = ARGV[3]
  if operation == "fence" then
    for i = 1, count do
      local value = state(i)
      if value and string.match(value, "^" .. epoch .. ":p") then return 0 end
    end
  end
  for i = 1, count do
    if operation == "fence" then
      redis.call("SET", KEYS[i], pending(owner))
    else
      redis.call("SET", KEYS[i], epoch .. ":r" .. ARGV[3+i] .. ":" .. owner)
    end
  end
  return 1
end
if operation == "finish" then
  for i = 1, count do
    if state(i) ~= pending(ARGV[3]) then return 0 end
  end
  for i = 1, count do
    redis.call("SET", KEYS[i], epoch .. ":r" .. ARGV[3+i] .. ":" .. ARGV[3])
  end
  return 1
end
if epoch ~= ARGV[3] then return false end
for i = 1, count do
  if revision(i) ~= ARGV[3+i] then return false end
end
if operation == "read" then return redis.call("GET", KEYS[count+1]) end
if operation == "publish" then
  redis.call("SET", KEYS[count+1], ARGV[count+4], "EX", ARGV[count+5])
end
return 1
`;

function checkVector(
  scopes: readonly string[],
  revisions?: readonly string[],
  owner?: string,
) {
  if (
    !scopes.length ||
    scopes.length > 256 ||
    scopes.some((scope) => !scope || scope.length > 256) ||
    new Set(scopes).size !== scopes.length ||
    (revisions &&
      (revisions.length !== scopes.length ||
        revisions.some((value) => !/^(0|[1-9]\d*)$/.test(value)))) ||
    (owner !== undefined && !/^[a-zA-Z0-9_-]{1,128}$/.test(owner))
  ) {
    throw new Error("Invalid cache revision vector");
  }
}

export function createRevisionCache(
  evaluate: EvalRedis,
  prefix: string,
): RevisionCache {
  if (!prefix || /[*?\[\]\\]/.test(prefix)) {
    throw new Error("A non-glob Redis key prefix is required");
  }

  const execute = (
    operation: string,
    scopes: readonly string[],
    args: string[],
    key?: string,
  ) => {
    checkVector(scopes);
    const keys = scopes.map((scope) => prefix + "scope:" + scope);
    if (key !== undefined) {
      keys.push(prefix + "payload:" + key);
    }
    return evaluate(script, keys, [operation, String(scopes.length), ...args]);
  };
  const fromSnapshot = (
    scopes: readonly string[],
    snapshot: RevisionSnapshot,
  ) => {
    if (snapshot.revisions.length !== scopes.length) {
      throw new Error("Invalid cache revision snapshot");
    }
    return [snapshot.generation, ...snapshot.revisions];
  };
  const payloadKey = async (
    scopes: readonly string[],
    snapshot: RevisionSnapshot,
    key: string,
  ) => {
    const bytes = new TextEncoder().encode(
      JSON.stringify([scopes, snapshot.generation, snapshot.revisions, key]),
    );
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  };

  return {
    async snapshot(scopes) {
      const vector = await execute("snapshot", scopes, []);
      if (!Array.isArray(vector) || vector.length !== scopes.length + 1) {
        return null;
      }
      const [generation, ...revisions] = vector.map(String);
      return { generation, revisions };
    },
    async read(scopes, snapshot, key) {
      const value = await execute(
        "read",
        scopes,
        fromSnapshot(scopes, snapshot),
        await payloadKey(scopes, snapshot, key),
      );
      return typeof value === "string" ? value : null;
    },
    async publish(scopes, snapshot, key, payload, ttl) {
      if (
        !Number.isSafeInteger(ttl) ||
        ttl < 1 ||
        ttl > 3600 ||
        new TextEncoder().encode(payload).byteLength > 1024 * 1024
      ) {
        return false;
      }

      return (
        (await execute(
          "publish",
          scopes,
          [...fromSnapshot(scopes, snapshot), payload, String(ttl)],
          await payloadKey(scopes, snapshot, key),
        )) === 1
      );
    },
    async current(scopes, snapshot) {
      return (
        (await execute("current", scopes, fromSnapshot(scopes, snapshot))) === 1
      );
    },
    async fence(scopes, owner) {
      checkVector(scopes, undefined, owner);
      return (await execute("fence", scopes, [owner])) === 1;
    },
    async finish(scopes, owner, committed) {
      checkVector(scopes, committed, owner);
      return (await execute("finish", scopes, [owner, ...committed])) === 1;
    },
    async reconcile(scopes, owner, committed) {
      checkVector(scopes, committed, owner);
      return (await execute("reconcile", scopes, [owner, ...committed])) === 1;
    },
  };
}

export function createScopedResults(store: RevisionCache) {
  const inFlight = new Map<string, Promise<unknown>>();

  return async function get<T>(request: {
    scopes: readonly string[];
    key: string;
    ttl: number;
    decode: (value: unknown) => T | undefined;
    compute: () => Promise<T>;
  }): Promise<{ value: T; hit: boolean }> {
    const { key, ttl, decode, compute } = request;
    const scopes = [...new Set(request.scopes)].sort();
    checkVector(scopes);
    const revisionOperation = async <R>(operation: () => Promise<R>) => {
      try {
        return await operation();
      } catch (cause) {
        throw new RevisionUnavailable(false, { cause });
      }
    };

    for (let attempt = 0; attempt < 2; attempt++) {
      const snapshot = await revisionOperation(() => store.snapshot(scopes));
      if (!snapshot) break;
      const payload = await revisionOperation(() =>
        store.read(scopes, snapshot, key),
      );
      if (payload !== null) {
        try {
          const value = decode(JSON.parse(payload));
          if (value !== undefined) return { value, hit: true };
        } catch {
          // Replace corrupted payloads using the same revision checks as a miss.
        }
      }

      const id = JSON.stringify([key, scopes, snapshot]);
      const shared = inFlight.get(id);
      let result: T;
      if (shared) {
        result = (await shared) as T;
      } else if (inFlight.size < 16) {
        const pending = Promise.resolve().then(compute);
        inFlight.set(id, pending);
        try {
          result = await pending;
        } finally {
          inFlight.delete(id);
        }
      } else {
        throw new RevisionUnavailable(false);
      }

      const published = await revisionOperation(() =>
        store.publish(scopes, snapshot, key, JSON.stringify(result), ttl),
      );
      if (
        published ||
        (await revisionOperation(() => store.current(scopes, snapshot)))
      ) {
        return { value: structuredClone(result), hit: false };
      }
    }

    throw new RevisionUnavailable(false);
  };
}

/** The adapter must lock all listed scopes in lexical order for the transaction. */
export interface RevisionTransactions<Tx> {
  withLocks<T>(
    scopes: readonly string[],
    work: (tx: Tx) => Promise<T>,
  ): Promise<T>;
}

export class RevisionUnavailable extends Error {
  constructor(
    readonly committed: boolean,
    options?: ErrorOptions,
  ) {
    super(
      committed
        ? "The change committed and is awaiting cache reconciliation"
        : "Cache coordination is unavailable",
      options,
    );
  }
}

export function createScopedMutations<Tx>(
  store: RevisionCache,
  database: RevisionTransactions<Tx>,
  newOwner: () => string,
) {
  return {
    async mutate<T>(
      scopes: readonly string[],
      persist: (
        tx: Tx,
        orderedScopes: readonly string[],
      ) => Promise<{ result: T; revisions: readonly string[] }>,
    ) {
      const ordered = [...new Set(scopes)].sort();
      checkVector(ordered);
      const owner = newOwner();
      const { result, revisions } = await database.withLocks(
        ordered,
        async (tx) => {
          try {
            if (!(await store.fence(ordered, owner))) {
              throw new Error("Scopes are pending");
            }
          } catch (cause) {
            throw new RevisionUnavailable(false, { cause });
          }

          return persist(tx, ordered);
        },
      );

      try {
        if (!(await store.finish(ordered, owner, revisions))) {
          throw new Error("Writer fence was lost");
        }
      } catch (cause) {
        throw new RevisionUnavailable(true, { cause });
      }

      return result;
    },

    async reconcile(
      scopes: readonly string[],
      read: (
        tx: Tx,
        orderedScopes: readonly string[],
      ) => Promise<readonly string[]>,
    ) {
      const ordered = [...new Set(scopes)].sort();
      checkVector(ordered);
      await database.withLocks(ordered, async (tx) => {
        const committed = await read(tx, ordered);
        try {
          if (!(await store.reconcile(ordered, newOwner(), committed))) {
            throw new Error("Cache reconciliation failed");
          }
        } catch (cause) {
          throw new RevisionUnavailable(false, { cause });
        }
      });
    },
  };
}
