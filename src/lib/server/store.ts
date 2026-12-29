import "server-only";

/*
 * Accounts, reports, counters and spending, kept in Redis over its REST interface:
 *   KV_REST_API_URL + KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
 * Every key starts with "noctask:" (or STORE_KEY_PREFIX). No scripts: the shared gateway does not allow them. Without a store nothing that costs
 * money or belongs to a person works.
 */
export type Store = {
  get(key: string): Promise<string | null>;
  mget(keys: string[]): Promise<(string | null)[]>;
  set(key: string, value: string, ttlSec?: number): Promise<void>;
  /** Sets only when the key is free; true when this call set it. */
  setNx(key: string, value: string, ttlSec: number): Promise<boolean>;
  /** Reads and removes in one step, so that only one caller gets the value. */
  take(key: string): Promise<string | null>;
  del(...keys: string[]): Promise<void>;
  /** Adds to several counters in one request and returns every new total. A counter ends `ttl` seconds after it began. */
  add(list: { key: string; by: number; ttl: number }[]): Promise<number[]>;
  incrByEx(key: string, by: number, ttl: number): Promise<number>;
  join(key: string, member: string): Promise<void>;
  leave(key: string, ...members: string[]): Promise<void>;
  members(key: string): Promise<string[]>;
};

export function redisStore(url: string, token: string, prefix: string): Store {
  const base = url.replace(/\/$/, "");
  const k = (key: string) => prefix + key;
  const run = async (...commands: (string | number)[][]): Promise<unknown[]> => {
    const res = await fetch(`${base}/pipeline`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(commands.map((c) => c.map(String))), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6_000) });
    if (!res.ok) throw new Error(`Store ${res.status}`);
    const out = (await res.json()) as { result?: unknown; error?: string }[];
    if (!Array.isArray(out) || out.length !== commands.length || out.some((e) => e.error)) throw new Error("Store refused");
    return out.map((e) => e.result);
  };
  const add: Store["add"] = async (list) => {
    const out = await run(...list.flatMap((x) => [["INCRBY", k(x.key), Math.trunc(x.by)], ["EXPIRE", k(x.key), x.ttl, "NX"]]));
    const totals = list.map((_, i) => Number(out[i * 2]));
    if (totals.some((n) => !Number.isFinite(n))) throw new Error("Store refused");
    return totals;
  };
  return {
    get: async (key) => (await run(["GET", k(key)]))[0] as string | null,
    mget: async (keys) => (keys.length ? ((await run(["MGET", ...keys.map(k)]))[0] as (string | null)[]) : []),
    set: async (key, value, ttl) => void (await run(ttl ? ["SET", k(key), value, "EX", ttl] : ["SET", k(key), value])),
    setNx: async (key, value, ttl) => (await run(["SET", k(key), value, "NX", "EX", ttl]))[0] === "OK",
    take: async (key) => (await run(["GETDEL", k(key)]))[0] as string | null,
    del: async (...keys) => void (keys.length && (await run(["DEL", ...keys.map(k)]))),
    add,
    incrByEx: async (key, by, ttl) => (await add([{ key, by, ttl }]))[0],
    join: async (key, m) => void (await run(["SADD", k(key), m])),
    leave: async (key, ...m) => void (m.length && (await run(["SREM", k(key), ...m]))),
    members: async (key) => ((await run(["SMEMBERS", k(key)]))[0] as string[] | null) ?? [],
  };
}

/** The same behaviour in memory, for tests. `down` makes every call fail, like a store that cannot be reached. */
export function memoryStore(now: () => number = Date.now): Store & { down: boolean; data: Map<string, { v: string; until: number }>; sets: Map<string, Set<string>> } {
  const data = new Map<string, { v: string; until: number }>();
  const sets = new Map<string, Set<string>>();
  const live = (key: string) => {
    const e = data.get(key);
    if (e && e.until <= now()) data.delete(key);
    return data.get(key) ?? null;
  };
  const put = (key: string, v: string, ttl?: number) => void data.set(key, { v, until: ttl ? now() + ttl * 1000 : Infinity });
  const s = {
    down: false,
    data,
    sets,
    async get(key: string) { up(); return live(key)?.v ?? null; },
    async mget(keys: string[]) { up(); return keys.map((k) => live(k)?.v ?? null); },
    async set(key: string, v: string, ttl?: number) { up(); put(key, v, ttl); },
    async setNx(key: string, v: string, ttl: number) { up(); if (live(key)) return false; put(key, v, ttl); return true; },
    async take(key: string) { up(); const v = live(key)?.v ?? null; data.delete(key); return v; },
    async del(...keys: string[]) { up(); for (const k of keys) { data.delete(k); sets.delete(k); } },
    async add(list: { key: string; by: number; ttl: number }[]) {
      up();
      return list.map(({ key, by, ttl }) => {
        const e = live(key);
        const n = Number(e?.v ?? 0) + Math.trunc(by);
        if (e) e.v = String(n);
        else put(key, String(n), ttl);
        return n;
      });
    },
    async incrByEx(key: string, by: number, ttl: number) { return (await s.add([{ key, by, ttl }]))[0]; },
    async join(key: string, m: string) { up(); sets.set(key, (sets.get(key) ?? new Set()).add(m)); },
    async leave(key: string, ...m: string[]) { up(); for (const x of m) sets.get(key)?.delete(x); if (!sets.get(key)?.size) sets.delete(key); },
    async members(key: string) { up(); return [...(sets.get(key) ?? [])]; },
  };
  function up() {
    if (s.down) throw new Error("Store down");
  }
  return s;
}

const g = globalThis as typeof globalThis & { __noctaskStore?: Store | null };
export function getStore(): Store | null {
  if (g.__noctaskStore !== undefined) return g.__noctaskStore;
  const e = process.env;
  const url = e.KV_REST_API_URL || e.UPSTASH_REDIS_REST_URL;
  const token = e.KV_REST_API_TOKEN || e.UPSTASH_REDIS_REST_TOKEN;
  return (g.__noctaskStore = url && token ? redisStore(url, token, e.STORE_KEY_PREFIX || "noctask:") : null);
}
