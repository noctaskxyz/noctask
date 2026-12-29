import { LIMITS, PER_MINUTE } from "@/config/limits";
import { isAddress } from "@/config/brand";
import { walletKey } from "@/lib/netkey";
import { validZone } from "@/lib/night/clock";
import type { Item, Section } from "@/lib/night/section";
import type { Step } from "@/lib/night/facts";
import type { Store } from "@/lib/server/store";
import type { Sub } from "@/lib/night/push";

/*
 * What is kept about a user: one record under the wallet address, up to 14 reports, and the numbers the next night compares with.
 *
 * Deleting has to work while a night is running. So every other key carries the moment the account was made, is written into a list first, and after
 * each write the account is looked up again: if it is gone, the writer takes its own key back. A later account of the same wallet has other keys.
 */
export type Account = { v: 1; address: string; /** When it was made; part of every key that belongs to it. */ born: number; /** Which of the places it holds. */ place: number; /** Since when the present hour is set. */ since: number; items: Item[]; hour: number; zone: string; cap: number; on: boolean; lastNight?: string };
export type Owner = Pick<Account, "address" | "born">;
export type Left = { label: string; address: string; why: string };
export type Brief = { night: string; manual: boolean; started: number; finished: number; sections: Section[]; left: Left[]; nano: number; cap: number; reads: number; steps: Step[] };
export type Listed = { night: string; at: number; changed: number; read: boolean };

const o = (a: Owner) => `${a.address}:${a.born.toString(36)}`;
export const KEY = {
  all: "accounts",
  account: (address: string) => `acct:${address}`,
  place: (n: number) => `place:${n}`,
  making: (address: string) => `making:${address}`,
  /** Names of all keys of a wallet, and of its open sign-ins. */
  written: (address: string) => `keys:${address}`,
  sessions: (address: string) => `sessions:${address}`,
  session: (hash: string) => `session:${hash}`,
  memory: (a: Owner, id: string) => `mem:${o(a)}:${id}`,
  brief: (a: Owner, night: string) => `brief:${o(a)}:${night}`,
  list: (a: Owner) => `briefs:${o(a)}`,
  lease: (a: Owner) => `lease:${o(a)}`,
  part: (a: Owner, night: string, id: string) => `part:${o(a)}:${night}:${id}`,
  paid: (a: Owner, night: string, id: string) => `paid:${o(a)}:${night}:${id}`,
  /** Name of the purse of one night; its counter is `spend:` and this. */
  purse: (a: Owner, night: string) => `night:${o(a)}:${night}`,
  subs: (a: Owner) => `subs:${o(a)}`,
  progress: (a: Owner) => `progress:${o(a)}`,
  seen: (a: Owner) => `seen:${o(a)}`,
  /** When the last page by hand was made, and how often one was tried since. */
  byHand: (a: Owner) => `byhand:${o(a)}`,
  tries: (a: Owner) => `tries:${o(a)}`,
};
const FOREVER = 10 * 365 * 86_400;
const DAY = 86_400;
const parse = <T>(s: string | null): T | null => {
  try {
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
};
export const readJson = async <T>(store: Store, key: string) => parse<T>(await store.get(key));
export const account = (store: Store, address: string) => readJson<Account>(store, KEY.account(address));

export type Wish = { items?: unknown; hour?: unknown; zone?: unknown; cap?: unknown; on?: unknown };
/** Checks what a user asks for. Returns the clean settings or the reason they were refused. */
export function check(w: Wish): { items: Item[]; hour: number; zone: string; cap: number; on: boolean } | string {
  if (!Array.isArray(w.items) || w.items.length > LIMITS.tasks) return `A watchlist holds at most ${LIMITS.tasks} entries.`;
  const items: Item[] = [];
  for (const x of w.items as { kind?: unknown; address?: unknown; label?: unknown }[]) {
    if (!x || (x.kind !== "token" && x.kind !== "wallet") || typeof x.address !== "string" || !isAddress(x.address)) return "Each entry needs a kind and an address of 0x and 40 characters.";
    const address = x.address.toLowerCase();
    const id = `${x.kind[0]}${address.slice(2)}`;
    if (items.some((i) => i.id === id)) return "The same entry is on the list twice.";
    items.push({ id, kind: x.kind, address, label: typeof x.label === "string" ? x.label.replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 24) : "" });
  }
  if (!Number.isInteger(w.hour) || (w.hour as number) < 0 || (w.hour as number) > 23) return "The hour must be between 0 and 23.";
  if (!validZone(w.zone)) return "This time zone is not known.";
  if (!(LIMITS.nightChoices as readonly number[]).includes(w.cap as number)) return "Choose one of the listed spending caps.";
  return { items, hour: w.hour as number, zone: w.zone, cap: w.cap as number, on: w.on !== false };
}


/* ---- keys that belong to an account */
export class Gone extends Error {}
export const alive = async (store: Store, a: Owner) => (await account(store, a.address))?.born === a.born;
export async function drop(store: Store, a: Owner, keys: string[]) {
  if (!keys.length) return;
  await store.del(...keys);
  await store.leave(KEY.written(a.address), ...keys);
}
/** Runs a write that makes `key`. Throws Gone, and leaves nothing, when the account was deleted before or during it. */
export async function owned<T>(store: Store, a: Owner, key: string, write: () => Promise<T>): Promise<T> {
  await store.join(KEY.written(a.address), key);
  const out = await write();
  if (await alive(store, a)) return out;
  await drop(store, a, [key]);
  throw new Gone("The account was deleted");
}
export const put = (store: Store, a: Owner, key: string, value: unknown, ttl?: number) => owned(store, a, key, () => store.set(key, typeof value === "string" ? value : JSON.stringify(value), ttl));

/* ---- places: one key each, taken with SET NX, so that two people can never get the same one */
const holder = (a: Owner) => o(a);
const PLACES = Array.from({ length: LIMITS.accounts }, (_, i) => KEY.place(i));
export const placesUsed = async (store: Store) => (await store.mget(PLACES)).filter((x) => x !== null).length;
/** Frees places whose account does not exist, which can only be left by a server that stopped in the middle of its work. */
async function sweep(store: Store, held: (string | null)[]): Promise<boolean> {
  let freed = false;
  for (const [i, h] of held.entries()) {
    if (!h) continue;
    const address = h.split(":")[0];
    const a = await account(store, address);
    if ((a && holder(a) === h && a.place === i) || (await store.get(KEY.making(address)))) continue;
    await store.del(KEY.place(i));
    freed = true;
  }
  return freed;
}
async function claim(store: Store, who: string): Promise<number | null> {
  let swept = false;
  for (let turn = 0; turn < 50; turn++) {
    const held = await store.mget(PLACES);
    const free = held.flatMap((h, i) => (h === null ? [i] : []));
    if (!free.length) {
      if (swept || !(await sweep(store, held))) return null;
      swept = true;
      continue;
    }
    const i = free[Math.floor(Math.random() * free.length)];
    if (await store.setNx(KEY.place(i), who, FOREVER)) return i;
  }
  return null;
}
/** Saves the record. False, and nothing is left of it, when the account was deleted in the meantime. */
export async function keep(store: Store, a: Account): Promise<boolean> {
  await store.set(KEY.account(a.address), JSON.stringify(a));
  if ((await store.get(KEY.place(a.place))) === holder(a)) return true;
  await store.del(KEY.account(a.address));
  await store.leave(KEY.all, a.address);
  return false;
}

export type Refused = "full" | "empty" | "network" | "busy" | "gone";
/** Makes or changes an account. `admit` is asked only when a new one would take a place. */
export async function change(store: Store, address: string, wish: Exclude<ReturnType<typeof check>, string>, now = Date.now(), admit: () => Promise<boolean> = async () => true): Promise<Account | Refused> {
  if (!wish.items.length) return "empty";
  const old = await account(store, address);
  if (old) {
    const same = old.hour === wish.hour && old.zone === wish.zone && old.on === wish.on;
    // Another hour or zone must not bring a second night for the same day, so the last night is kept.
    const next: Account = { v: 1, address, born: old.born, place: old.place, since: same ? old.since : now, ...(old.lastNight ? { lastNight: old.lastNight } : {}), ...wish };
    if (!(await keep(store, next))) return "gone";
    await drop(store, next, old.items.filter((i) => !next.items.some((n) => n.id === i.id)).map((i) => KEY.memory(next, i.id)));
    return next;
  }
  // Two windows of the same wallet must not take two places.
  if (!(await store.setNx(KEY.making(address), "1", 20))) return "busy";
  try {
    if (await account(store, address)) return "busy";
    if (!(await admit())) return "network";
    const place = await claim(store, holder({ address, born: now }));
    if (place === null) return "full";
    const next: Account = { v: 1, address, born: now, place, since: now, ...wish };
    try {
      await store.join(KEY.all, address);
      if (!(await keep(store, next))) return "gone";
      await put(store, next, KEY.seen(next), String(now));
    } catch (e) {
      if (e instanceof Gone) return "gone";
      await store.del(KEY.account(address), KEY.place(place)).catch(() => undefined);
      await store.leave(KEY.all, address).catch(() => undefined);
      throw e;
    }
    return next;
  } finally {
    await store.del(KEY.making(address)).catch(() => undefined);
  }
}
/** Notes that somebody looked, at most once a day. An account nobody opens for a long time gives its place back. */
export async function touch(store: Store, a: Owner, now = Date.now()) {
  if (now - Number((await store.get(KEY.seen(a))) ?? 0) > DAY * 1000) await put(store, a, KEY.seen(a), String(now)).catch((e) => { if (!(e instanceof Gone)) throw e; });
}
export async function clearIdle(store: Store, now = Date.now()): Promise<number> {
  let n = 0;
  for (const address of await store.members(KEY.all)) {
    const a = await account(store, address);
    if (a && now - Math.max(a.born, Number((await store.get(KEY.seen(a))) ?? 0)) > LIMITS.idleDays * DAY * 1000) {
      await erase(store, address);
      n++;
    }
  }
  return n;
}

/**
 * Removes everything that belongs to a wallet: the record and its place first, so that whatever still runs notices, then every key on its list, then the
 * sign-ins of every browser. Sums of money of the whole service stay; they name nobody.
 */
export async function erase(store: Store, address: string, now = Date.now()) {
  const a = await account(store, address);
  // Without a readable record the place is searched by its holder.
  const place = a ? a.place : (await store.mget(PLACES)).findIndex((h) => h?.startsWith(`${address}:`));
  await store.del(KEY.account(address), ...(place >= 0 ? [KEY.place(place)] : []));
  await store.leave(KEY.all, address);
  for (let turn = 0; turn < 5; turn++) {
    const keys = await store.members(KEY.written(address));
    if (!keys.length) break;
    await store.del(...keys);
    await store.leave(KEY.written(address), ...keys);
  }
  const minute = Math.floor(now / 60_000);
  await store.del(...Object.keys(PER_MINUTE).flatMap((k) => [minute - 1, minute, minute + 1].map((m) => `rl:${k}:${walletKey(address)}:${m}`)));
  await closeSessions(store, address);
}

/* ---- sign-ins */
const WEEK = 7 * DAY;
/** Opens a sign-in under the hash of its key. False when the wallet deleted everything at this very moment. */
export async function openSession(store: Store, address: string, hash: string): Promise<boolean> {
  const old = await store.members(KEY.sessions(address));
  const dead = (await store.mget(old.map(KEY.session))).flatMap((v, i) => (v === null ? [old[i]] : []));
  if (dead.length) await store.leave(KEY.sessions(address), ...dead);
  await store.join(KEY.sessions(address), hash);
  await store.set(KEY.session(hash), address, WEEK);
  if ((await store.members(KEY.sessions(address))).includes(hash)) return true;
  await store.del(KEY.session(hash));
  return false;
}
export async function closeSession(store: Store, address: string, hash: string) {
  await store.leave(KEY.sessions(address), hash);
  await store.del(KEY.session(hash));
}
async function closeSessions(store: Store, address: string) {
  for (let turn = 0; turn < 5; turn++) {
    const all = await store.members(KEY.sessions(address));
    if (!all.length) return;
    // Off the list first: a sign-in that is being written looks at the list last.
    await store.leave(KEY.sessions(address), ...all);
    await store.del(...all.map(KEY.session));
  }
}
export const subs = async (store: Store, a: Owner) => (await readJson<Sub[]>(store, KEY.subs(a))) ?? [];
