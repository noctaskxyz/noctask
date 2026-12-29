import { LIMITS } from "@/config/limits";
import type { Store } from "@/lib/server/store";

/*
 * The spending limit. Before a paid call its highest possible price is added to every counter it touches, in one store request. Each counter answers
 * with its own new total, so two callers can never both see room for the last cent: a call goes ahead only when all totals, its own price included, are
 * within their limits. Afterwards the counters are set back to what was really used. Whatever is unclear stays counted at the highest price.
 */
const DAY = 86_400;
export type Purse = { /** Who pays, e.g. one user's night. */ name: string; cap: number };
export type Hold = { keys: { key: string; ttl: number }[]; nano: number };
export type Refusal = "night" | "day" | "month" | "store";

export const periods = (now: number) => {
  const iso = new Date(now).toISOString();
  return { day: `spend:day:${iso.slice(0, 10)}`, month: `spend:month:${iso.slice(0, 7)}` };
};

export async function reserve(store: Store | null, purse: Purse, nano: number, now = Date.now()): Promise<{ ok: true; hold: Hold } | { ok: false; why: Refusal }> {
  if (!store || !Number.isSafeInteger(nano) || nano <= 0) return { ok: false, why: "store" };
  const p = periods(now);
  const keys = [{ key: `spend:${purse.name}`, ttl: 3 * DAY }, { key: p.day, ttl: 3 * DAY }, { key: p.month, ttl: 40 * DAY }];
  const caps = [purse.cap, LIMITS.dayNano, LIMITS.monthNano];
  let totals: number[];
  try {
    totals = await store.add(keys.map((k) => ({ ...k, by: nano })));
  } catch {
    return { ok: false, why: "store" }; // It may have been counted. That errs on the side of spending less.
  }
  const over = totals.findIndex((t, i) => t > caps[i]);
  if (over < 0) return { ok: true, hold: { keys, nano } };
  await store.add(keys.map((k) => ({ ...k, by: -nano }))).catch(() => undefined);
  return { ok: false, why: (["night", "day", "month"] as const)[over] };
}

/** Replaces the held price by the real one. `null` means nobody knows what it cost: the whole hold stays. */
export async function settle(store: Store, hold: Hold, used: number | null): Promise<number> {
  if (used === null || !Number.isFinite(used) || used < 0) return hold.nano;
  const real = Math.ceil(used);
  if (real !== hold.nano) await store.add(hold.keys.map((k) => ({ ...k, by: real - hold.nano }))).catch(() => undefined);
  return real;
}

export async function spent(store: Store, now = Date.now()): Promise<{ day: number; month: number }> {
  const p = periods(now);
  const [d, m] = await store.mget([p.day, p.month]);
  return { day: Number(d ?? 0), month: Number(m ?? 0) };
}
