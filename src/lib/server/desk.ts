import "server-only";
import { LIMITS } from "@/config/limits";
import { EXAMPLES } from "@/config/places";
import { network, Reader, visitors, type Transport } from "@/lib/chain/node";
import type { Step } from "@/lib/night/facts";
import { modelReady } from "@/lib/night/model";
import { isLimit, NotReadable, readSection, summarise, type Item, type Memory, type Section } from "@/lib/night/section";
import { getStore } from "@/lib/server/store";
import { publicError } from "@/lib/server/public-error";

/*
 * Readings without an account: the public example and an address a visitor types in. Everybody who asks for the same address shares one reading, which
 * stays for a while. One network may have one reading under way, so nobody can take all of them. The example has a lane of its own, and its last good
 * reading is shown while a new one is made. Only the example may be given a paid summary, at most once an hour and token and within its daily limit.
 */
type Event = { step: Step } | { section: Section; readAt: number } | { error: string };
export type Job = { events: Event[]; done: boolean; wake: Set<() => void>; until: number; net: string | null };
const FRESH = { example: 60 * 60_000, reading: 10 * 60_000 };
/** The last good example is shown up to this age while a new one is read. */
const STALE = 24 * 60 * 60_000;
const MAX_JOBS = 200;

const g = globalThis as typeof globalThis & { __noctaskJobs?: Map<string, Job>; __noctaskPools?: Map<string, Memory>; __noctaskLast?: Map<string, Job> };
const jobs = (g.__noctaskJobs ??= new Map());
/** Pools of the examples. They never move, so the next reading only looks for new ones. Nothing is remembered about other addresses. */
const known = (g.__noctaskPools ??= new Map());
const lastGood = (g.__noctaskLast ??= new Map());
const push = (j: Job, e: Event) => {
  j.events.push(e);
  for (const w of j.wake) w();
};
const last = (j: Job) => j.events.at(-1) as Extract<Event, { section: Section }>;
const readAt = (j: Job) => last(j).readAt;
const missing = (j: Job) => last(j).section.facts.filter((f) => f.state === "unread").length;
export const isExample = (address: string) => EXAMPLES.some((e) => e.address === address);

/** The reading of an address that is fresh or under way; otherwise it starts one. "full" when too many are running, "yours" when this network has one already. */
export function reading(kind: "token" | "wallet", address: string, net: string | null, transport?: Transport): Job | "full" | "yours" {
  const key = `${kind}:${address}`;
  const now = Date.now();
  const example = kind === "token" && isExample(address);
  const old = jobs.get(key);
  const good = example ? lastGood.get(key) : undefined;
  const usable = good && now - readAt(good) < STALE ? good : null;
  if (old && (!old.done || old.until > now)) return usable ?? old;
  if (!example) {
    const running = [...jobs.values()].filter((j) => !j.done && j.net !== "example");
    if (net !== null && running.filter((j) => j.net === net).length >= LIMITS.readingsPerNetwork) return "yours";
    if (running.length >= LIMITS.readings) return "full";
  }
  for (const [k, j] of jobs) if (jobs.size >= MAX_JOBS && j.done) jobs.delete(k);
  const job: Job = { events: [], done: false, wake: new Set(), until: Infinity, net: example ? "example" : net };
  jobs.set(key, job);
  void work(job, { id: key, kind, address, label: "" }, example, transport ?? (example ? network : visitors)).then(() => {
    // Forgotten as soon as it is too old to be shown again, whether somebody comes or not.
    setTimeout(() => { if (jobs.get(key) === job) jobs.delete(key); }, Math.max(0, job.until - Date.now())).unref();
  });
  return usable ?? job;
}
export const hasFresh = (kind: string, address: string) => {
  const j = jobs.get(`${kind}:${address}`);
  return Boolean(j && (!j.done || j.until > Date.now()));
};

async function work(job: Job, item: Item, example: boolean, transport: Transport) {
  const say = (step: Step) => push(job, { step });
  const store = getStore();
  try {
    const r = new Reader(LIMITS.readingReads, transport, Date.now() + 120_000);
    const latest = await r.block("latest");
    const head = await r.block(latest.number - 5);
    const got = await readSection(r, item, (example && known.get(item.id)) || {}, head, LIMITS.firstHours, say);
    if (example && got.memory.token) known.set(item.id, { token: { pools: got.memory.token.pools, poolsTo: got.memory.token.poolsTo } });
    const day = new Date().toISOString().slice(0, 10);
    const section = example && store && modelReady()
      ? await summarise(got.section, { store, purse: { name: `example:${day}`, cap: LIMITS.exampleDayNano }, claim: async () => true }, say)
      : { ...got.section, note: "" };
    push(job, { section, readAt: Date.now() });
    // A reading with gaps is tried again sooner, and does not push out a more complete one of the same day.
    const gaps = missing(job);
    job.until = Date.now() + (example && !gaps ? FRESH.example : section.late ? 60_000 : FRESH.reading);
    const before = lastGood.get(item.id);
    if (example && (!before || missing(before) >= gaps || Date.now() - readAt(before) > STALE)) lastGood.set(item.id, job);
  } catch (e) {
    const why = e instanceof NotReadable ? e.message : isLimit(e) ? "This address has too much activity for a reading without an account, or the chain was too slow." : null;
    if (!why) publicError("reading", e);
    push(job, { error: why ?? "The chain did not answer. Try again in a minute." });
    // A wrong address stays wrong for a while; a silent node may be back soon.
    job.until = Date.now() + (e instanceof NotReadable ? FRESH.reading : 15_000);
  } finally {
    job.done = true;
    for (const w of job.wake) w();
  }
}

/** One JSON object per line: every step so far, then new ones as they happen, then the report. */
export function stream(job: Job): Response {
  const enc = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream({
    start(c) {
      let i = 0;
      const flush = () => {
        while (i < job.events.length) c.enqueue(enc.encode(`${JSON.stringify(job.events[i++])}\n`));
        if (job.done) {
          stop();
          c.close();
        }
      };
      stop = () => void job.wake.delete(flush);
      job.wake.add(flush);
      flush();
    },
    cancel: () => stop(),
  });
  return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
