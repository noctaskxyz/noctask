import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITS } from "@/config/limits";
import { account, change, check, clearIdle, closeSession, erase, KEY, openSession, touch, type Account } from "@/lib/night/accounts";
import { runNight, tick, type Tools } from "@/lib/night/run";
import { memoryStore } from "@/lib/server/store";
import { ME, oneNight, timeOf, TOKEN, user } from "@t/world";

/* Places of the first stage, and what is left of an account after it was deleted. */
const NIGHT = "2026-09-20";
type Wish = Exclude<ReturnType<typeof check>, string>;
const wish = (items: object[] = [{ kind: "token", address: TOKEN }], more: object = {}) => {
  const w = check({ items, hour: 3, zone: "UTC", cap: LIMITS.nightChoices[3], on: true, ...more });
  assert.ok(typeof w !== "string", String(w));
  return w as Wish;
};
const BOTH = [{ kind: "token", address: TOKEN }, { kind: "wallet", address: ME }];
/** The made-up chain lives in September 2026; the account was made some days before its night. */
const MADE = timeOf(oneNight().head) * 1000 - 5 * 86_400_000;
/** Every key and every set in the store, without any exception. */
const everything = (s: ReturnType<typeof memoryStore>) => [...s.data.keys(), ...s.sets.keys()].sort();
/** The only things that may stay: sums of money for everybody together. They name no wallet and no address. */
const SUMS = /^spend:(day:\d{4}-\d\d-\d\d|month:\d{4}-\d\d)$/;
const clean = (s: ReturnType<typeof memoryStore>) => {
  assert.deepEqual(everything(s).filter((k) => !SUMS.test(k)), []);
  assert.ok(![...s.data.values()].some((e) => /0x[0-9a-f]{40}/i.test(e.v)), "no value names an address");
};
const tools = (store: Tools["store"]): Tools => {
  const w = oneNight();
  return { store, transport: w.transport, now: () => timeOf(w.head) * 1000, send: async () => 201, write: async () => ({ picks: ["price"], used: 500, note: "ok" }) };
};

test("twenty people at once cannot take the last place twice", async () => {
  const s = memoryStore();
  for (let i = 0; i < LIMITS.accounts - 1; i++) assert.notEqual(await change(s, user(i), wish()), "full");
  // Every read of the store arrives late, as over a network.
  const late = <T extends unknown[], R>(f: (...a: T) => Promise<R>) => async (...a: T) => { const r = await f(...a); await new Promise((z) => setTimeout(z, Math.random() * 5)); return r; };
  const slow = { ...s, get: late(s.get), mget: late(s.mget), members: late(s.members), setNx: late(s.setNx) };
  const got = await Promise.all(Array.from({ length: 20 }, (_, i) => change(slow, user(500 + i), wish())));
  assert.equal(got.filter((x) => typeof x !== "string").length, 1);
  assert.equal((await s.members("accounts")).length, LIMITS.accounts);
});

test("an account without an address takes no place", async () => {
  const s = memoryStore();
  assert.equal(typeof await change(s, ME, wish([])), "string");
  assert.deepEqual(everything(s), []);
});

test("a deleted account gives its place back", async () => {
  const s = memoryStore();
  for (let i = 0; i < LIMITS.accounts; i++) await change(s, user(i), wish());
  assert.equal(await change(s, ME, wish()), "full");
  await erase(s, user(7));
  assert.notEqual(await change(s, ME, wish()), "full");
});

test("delete after a finished night leaves nothing", async () => {
  const s = memoryStore();
  await change(s, ME, wish(BOTH), MADE);
  assert.equal(await runNight(tools(s), ME, NIGHT), "done");
  await erase(s, ME);
  clean(s);
});

test("delete after an address was taken off the list leaves nothing", async () => {
  const s = memoryStore();
  await change(s, ME, wish(BOTH), MADE);
  await runNight(tools(s), ME, NIGHT);
  await change(s, ME, wish([BOTH[1]]), MADE + 1);
  await erase(s, ME);
  clean(s);
});

test("delete at any moment of a night leaves nothing once the night has noticed", async () => {
  // Counts the store calls of a whole night, then deletes the account after each one of them.
  let calls = 0;
  let cut = -1;
  const spy = (s: ReturnType<typeof memoryStore>) => {
    const out: Record<string, unknown> = { ...s };
    for (const name of ["get", "mget", "set", "setNx", "take", "del", "add", "incrByEx", "join", "leave", "members"] as const) {
      const real = s[name] as (...a: unknown[]) => Promise<unknown>;
      out[name] = async (...a: unknown[]) => {
        const r = await real(...a);
        if (calls++ === cut) await erase(s, ME);
        return r;
      };
    }
    return out as unknown as Tools["store"];
  };
  let s = memoryStore();
  await change(s, ME, wish(BOTH), MADE);
  await runNight(tools(spy(s)), ME, NIGHT);
  const total = calls;
  assert.ok(total > 20, `${total}`);
  for (cut = 0; cut < total; cut++) {
    s = memoryStore();
    calls = 0;
    await change(s, ME, wish(BOTH), MADE);
    await runNight(tools(spy(s)), ME, NIGHT);
    clean(s);
  }
});

test("one broken record does not stop the night of the others", async () => {
  const s = memoryStore();
  await change(s, ME, wish(), MADE);
  await s.join("accounts", user(1));
  await s.set(`acct:${user(1)}`, "{broken");
  await s.join("accounts", user(2));
  await s.set(`acct:${user(2)}`, JSON.stringify({ address: user(2), born: 1, since: 1, items: [{}], hour: 3, zone: "No/Where", on: true }));
  const t = tools(s);
  const morning = Math.floor(t.now!() / 86_400_000) * 86_400_000 + 4 * 3_600_000;
  assert.equal(await tick({ ...t, now: () => morning }), 1);
});

test("a store that fails for a moment does not lock the night for a quarter of an hour", async () => {
  const s = memoryStore();
  await change(s, ME, wish(), MADE);
  let fails = 2;
  const shaky = { ...s, del: async (...k: string[]) => { if (k.some((x) => x.startsWith("lease:")) && fails-- > 0) throw new Error("down"); return s.del(...k); } };
  await runNight(tools(shaky), ME, NIGHT);
  assert.deepEqual([...s.data.keys()].filter((k) => k.startsWith("lease:")), []);
});

test("an account nobody opened for a month gives its place back, one that is used stays", async () => {
  const s = memoryStore();
  const day = 86_400_000;
  const a = (await change(s, ME, wish(BOTH), MADE)) as Account;
  await change(s, user(1), wish(), MADE);
  await touch(s, a, MADE + 20 * day);
  assert.equal(await clearIdle(s, MADE + (LIMITS.idleDays + 1) * day), 1);
  assert.deepEqual(await s.members("accounts"), [ME]);
  assert.equal(await clearIdle(s, MADE + (LIMITS.idleDays + 22) * day), 1);
  clean(s);
});

test("a new account can be refused by its network, a change of an old one cannot", async () => {
  const s = memoryStore();
  const no = async () => false;
  assert.equal(await change(s, ME, wish(), MADE, no), "network");
  assert.deepEqual(everything(s), []);
  await change(s, ME, wish(), MADE);
  assert.notEqual(await change(s, ME, wish(BOTH), MADE, no), "network");
});

test("two windows of one wallet take one place", async () => {
  const s = memoryStore();
  await Promise.all([change(s, ME, wish(), MADE), change(s, ME, wish(BOTH), MADE + 1)]);
  assert.equal([...s.data.keys()].filter((k) => k.startsWith("place:")).length, 1);
});

test("a place left behind by a server that stopped is found again when all are taken", async () => {
  const s = memoryStore();
  for (let i = 0; i < LIMITS.accounts; i++) await change(s, user(i), wish(), MADE);
  await s.del(`acct:${user(3)}`); // as if the server had stopped between the two writes
  assert.equal(typeof await change(s, ME, wish(), MADE), "object");
});

test("delete ends the sign-ins of every browser, also one that is being opened", async () => {
  const s = memoryStore();
  await change(s, ME, wish(), MADE);
  assert.ok(await openSession(s, ME, "a"));
  assert.ok(await openSession(s, ME, "b"));
  await closeSession(s, ME, "a");
  assert.equal(await s.get(KEY.session("a")), null);
  await erase(s, ME);
  clean(s);
  // The delete arrives between any two steps of a sign-in.
  for (const at of ["join", "set"] as const) {
    const t = memoryStore();
    const cut = { ...t, [at]: async (...x: [string, string, number?]) => { await (t[at] as (...y: unknown[]) => Promise<void>)(...x); await erase(t, ME); } };
    assert.equal(await openSession(cut, ME, "c"), false, at);
    clean(t);
  }
});

test("saving while everything is deleted does not bring the account back", async () => {
  for (const at of ["get", "set", "setNx", "join", "mget"] as const) for (const old of [true, false]) for (let n = 0; n < 6; n++) {
    const s = memoryStore();
    if (old) await change(s, ME, wish(BOTH), MADE);
    let k = 0;
    const cut = { ...s, [at]: async (...x: unknown[]) => { const r = await (s[at] as (...y: unknown[]) => Promise<unknown>)(...x); if (k++ === n) await erase(s, ME); return r; } };
    const got = await change(cut as typeof s, ME, wish(), MADE + 5);
    // Deleted after the save was finished: then the save was real, and nothing is left of it either.
    if (typeof got === "string" || !(await account(s, ME))) clean(s);
    else assert.equal((await account(s, ME))!.born, got.born, `${at} ${n}`);
  }
});

test("a deleted wallet can begin again, and an old night does not touch its new account", async () => {
  const s = memoryStore();
  await change(s, ME, wish(BOTH), MADE);
  let again: Account | null = null;
  const t = { ...tools(s), write: async () => {
    if (!again) {
      await erase(s, ME);
      again = (await change(s, ME, wish(), MADE + 9)) as Account;
    }
    return { picks: ["price"], used: 500, note: "ok" };
  } };
  assert.equal(await runNight(t, ME, NIGHT), "gone");
  const born = MADE.toString(36);
  assert.deepEqual(everything(s).filter((k) => k.includes(born)), []);
  assert.equal((await account(s, ME))?.born, again!.born);
  assert.equal(await runNight(t, ME, NIGHT), "done");
});

test("one page by hand in 24 hours, in every time zone", async () => {
  const s = memoryStore();
  await change(s, ME, wish(), MADE);
  assert.equal(await runNight(tools(s), ME, "2026-09-23-now", true), "done");
  for (const [i, zone] of ["Pacific/Kiritimati", "Etc/GMT+12"].entries()) {
    await change(s, ME, wish(undefined, { zone }), MADE + i);
    assert.equal(await runNight(tools(s), ME, `2026-09-2${4 + i}-now`, true), "early");
  }
});
