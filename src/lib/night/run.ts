import { randomUUID } from "node:crypto";
import { LIMITS } from "@/config/limits";
import { network, Reader, type Block, type Transport } from "@/lib/chain/node";
import { account, alive, clearIdle, drop, Gone, keep, KEY, owned, put, readJson, subs, type Account, type Brief, type Left, type Listed } from "@/lib/night/accounts";
import { shouldRun } from "@/lib/night/clock";
import type { Step } from "@/lib/night/facts";
import { notify, type Send } from "@/lib/night/push";
import { isLimit, NotReadable, readSection, summarise, type Memory, type Section, type Write } from "@/lib/night/section";
import { publicError } from "@/lib/server/public-error";
import type { Store } from "@/lib/server/store";

/*
 * One night of one user. It can be started again at any time: finished tasks are taken from the store, a paid call is claimed before it is made, and the
 * report is saved once. A second server or a second tick finds the lease taken and leaves. If the account is deleted meanwhile, the run stops at its
 * next step and takes back whatever it wrote.
 */
export type Tools = { store: Store; transport?: Transport; write?: Write; send?: Send; now?: () => number; /** How long a whole night may take, in ms. */ deadline?: number };
/** The lease is short and renewed while the work goes on, so a server that vanished or lost its store blocks a night for two minutes at most. */
const LEASE = 120;
const RENEW = 30_000;
const DEADLINE = 10 * 60_000;
const DAY = 86_400;

export type Outcome = "done" | "busy" | "gone" | "failed" | "early";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runNight(t: Tools, address: string, night: string, manual = false): Promise<Outcome> {
  const { store } = t;
  const clock = t.now ?? Date.now;
  const me = randomUUID();
  const a = await account(store, address);
  if (!a) return "gone";
  const lease = KEY.lease(a);
  const mine = [lease, KEY.progress(a), KEY.list(a), KEY.brief(a, night), KEY.byHand(a), KEY.subs(a), `spend:${KEY.purse(a, night)}`, ...a.items.flatMap((i) => [KEY.part(a, night, i.id), KEY.paid(a, night, i.id), KEY.memory(a, i.id)])];
  let beat: Promise<unknown> = Promise.resolve();
  let timer: NodeJS.Timeout | undefined;
  try {
    if (!(await owned(store, a, lease, () => store.setNx(lease, me, LEASE)))) return "busy";
    timer = setInterval(() => {
      beat = beat.then(async () => { if ((await store.get(lease)) === me) await store.set(lease, me, LEASE); }).catch(() => undefined);
    }, RENEW);
    timer.unref();
    return await work(t, a, night, manual, async () => (await store.get(lease)) === me);
  } catch (e) {
    if (e instanceof Gone) return "gone";
    throw e;
  } finally {
    clearInterval(timer);
    await beat;
    await release(store, a, lease, me, mine, clock);
  }
}
/** Gives the lease back, and cleans up after an account that is gone. A store that fails for a moment is asked again. */
async function release(store: Store, a: Account, lease: string, me: string, mine: string[], clock: () => number) {
  for (const wait of [0, 300, 1_500, 5_000]) {
    if (wait) await sleep(wait);
    try {
      if (!(await alive(store, a))) await drop(store, a, mine);
      else if ((await store.get(lease)) === me) {
        await drop(store, a, [KEY.progress(a), lease]);
        // Deleted between the two questions: then the list of keys was written once more.
        if (!(await alive(store, a))) await drop(store, a, mine);
      }
      return;
    } catch {
      // Asked again; the lease also ends by itself.
    }
  }
  publicError("lease", new Error(`not given back at ${clock()}`));
}

async function work(t: Tools, a: Account, night: string, manual: boolean, stillMine: () => Promise<boolean>): Promise<Outcome> {
  const { store } = t;
  const clock = t.now ?? Date.now;
  if (await store.get(KEY.brief(a, night))) {
    await finish(store, a, night, manual);
    return "done";
  }
  if (manual && (await store.get(KEY.byHand(a)))) return "early";
  const started = clock();
  const until = Date.now() + (t.deadline ?? DEADLINE);
  const steps: Step[] = [];
  let used = 0;
  const say = async (what: string) => {
    steps.push({ at: clock(), what, reads: used, nano: 0 });
    await put(store, a, KEY.progress(a), { night, what, at: clock() }, 600);
  };
  await say(`Started with ${a.items.length} of ${LIMITS.tasks} tasks`);
  const first = new Reader(6, t.transport ?? network, until);
  const latest = await first.block("latest");
  // A few blocks behind the newest one, so that every question sees the same finished state.
  const head: Block = await first.block(Math.max(1, latest.number - 5));
  used += first.requests;
  const sections: Section[] = [];
  const left: Left[] = [];
  const tasks = a.items;
  const purse = KEY.purse(a, night);
  for (const [i, item] of tasks.entries()) {
    const name = { label: item.label, address: item.address };
    const partKey = KEY.part(a, night, item.id);
    const done = await readJson<Section>(store, partKey);
    if (done) {
      sections.push(done);
      used += done.reads;
      await say(`Task ${i + 1} was already finished before an interruption`);
      continue;
    }
    if (Date.now() > until) {
      left.push({ ...name, why: "The night took too long." });
      continue;
    }
    // Questions and time that are left are shared between the tasks that are left, so that one large token cannot use up the others' part.
    const r = new Reader(Math.floor((LIMITS.nightReads - used) / (tasks.length - i)), t.transport ?? network, Date.now() + (until - Date.now()) / (tasks.length - i));
    await say(`Task ${i + 1}: reading ${item.kind} ${item.address}`);
    try {
      const memory = (await readJson<Memory>(store, KEY.memory(a, item.id))) ?? {};
      // A report asked for by hand always covers the last 24 hours and moves nothing for the night.
      const got = await readSection(r, item, manual ? { ...memory, to: undefined, wallet: undefined, token: memory.token && { ...memory.token, state: undefined } } : memory, head, LIMITS.firstHours);
      const paid = KEY.paid(a, night, item.id);
      const s = await summarise(got.section, {
        store, purse: { name: purse, cap: a.cap }, write: t.write,
        // The counter of this night is written by the reservation, so it goes on the list of keys first.
        alive: async () => { await store.join(KEY.written(a.address), `spend:${purse}`); return alive(store, a); },
        claim: () => owned(store, a, paid, () => store.setNx(paid, "1", 3 * DAY)),
      });
      // The part goes first. A crash after it repeats some hours in the next report instead of losing them.
      await put(store, a, partKey, s, 2 * DAY);
      await put(store, a, KEY.memory(a, item.id), manual ? { ...memory, token: got.memory.token && { ...got.memory.token, state: memory.token?.state } } : got.memory, 60 * DAY);
      sections.push(s);
    } catch (e) {
      if (e instanceof Gone) throw e;
      const why = isLimit(e) ? ((e as Error).message === "time" ? "The night took too long." : "The limit of chain requests for one night was reached.") : e instanceof NotReadable ? e.message : "The chain or the store did not answer.";
      left.push({ ...name, why });
      await say(`Task ${i + 1} was left out: ${why}`);
    }
    used += r.requests;
  }
  if (tasks.length && !sections.length && left.every((l) => l.why === "The chain or the store did not answer.")) return "failed"; // Tried again on the next tick.
  await say(`Finished: ${sections.length} in the report, ${left.length} left out`);
  // The counter knows what was spent, also for a task that was interrupted after its order.
  const counted = Number((await store.get(`spend:${purse}`)) ?? 0);
  const brief: Brief = { night, manual, started, finished: clock(), sections, left, nano: Math.max(counted, sections.reduce((s, x) => s + x.nano, 0)), cap: a.cap, reads: used, steps };
  if (!(await stillMine())) return (await alive(store, a)) ? "busy" : "gone"; // Another server took over in the meantime.
  await put(store, a, KEY.brief(a, night), brief, LIMITS.keepNights * DAY);
  const list = ((await readJson<Listed[]>(store, KEY.list(a))) ?? []).filter((l) => l.night !== night && l.at > clock() - LIMITS.keepNights * DAY * 1000);
  await put(store, a, KEY.list(a), [{ night, at: brief.finished, changed: sections.reduce((s, x) => s + x.facts.filter((f) => f.state === "changed").length, 0), read: false }, ...list].slice(0, LIMITS.keepNights * 2), LIMITS.keepNights * DAY);
  if (manual) await put(store, a, KEY.byHand(a), String(clock()), LIMITS.byHandHours * 3600);
  await finish(store, a, night, manual);
  const browsers = await subs(store, a);
  if (browsers.length) {
    const good = await notify(browsers, t.send);
    if (good.length !== browsers.length) await put(store, a, KEY.subs(a), good);
  }
  return "done";
}
async function finish(store: Store, a: Account, night: string, manual: boolean) {
  if (manual) return;
  const now = await account(store, a.address);
  if (!now || now.born !== a.born) throw new Gone();
  if ((now.lastNight ?? "") >= night) return;
  if (!(await keep(store, { ...now, lastNight: night }))) throw new Gone();
  // Names of keys that have run out by themselves leave the list.
  const old = new Date(Date.parse(`${night}T12:00:00Z`) - (LIMITS.keepNights + 6) * DAY * 1000).toISOString().slice(0, 10);
  const stale = (await store.members(KEY.written(a.address))).filter((k) => (k.match(/:(\d{4}-\d{2}-\d{2})(:|-|$)/)?.[1] ?? "9") < old);
  if (stale.length) await drop(store, a, stale);
}

/** Looks once at every account and works through the nights that are due, two at a time. */
export async function tick(t: Tools): Promise<number> {
  const clock = t.now ?? Date.now;
  const { store } = t;
  await store.set("tick:last", String(clock()), 7 * DAY);
  if (await store.setNx("tick:idle", "1", 3600)) await clearIdle(store, clock()).catch((e) => publicError("idle accounts", e));
  const all = await store.members(KEY.all);
  const due: { address: string; night: string }[] = [];
  for (const [i, raw] of (await store.mget(all.map(KEY.account))).entries()) {
    if (!raw) continue;
    // One record that cannot be read must not stop the night of everybody else.
    try {
      const a = JSON.parse(raw) as Account;
      const night = a.items.length ? shouldRun(clock(), a) : null;
      if (night) due.push({ address: all[i], night });
    } catch (e) {
      publicError("account record", e);
    }
  }
  let done = 0;
  const next = async () => {
    for (let d = due.shift(); d; d = due.shift()) if ((await runNight(t, d.address, d.night).catch(() => "failed")) === "done") done++;
  };
  await Promise.all([next(), next()]);
  return done;
}
