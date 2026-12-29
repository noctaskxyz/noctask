import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITS } from "@/config/limits";
import { PLACE, topic } from "@/config/places";
import { Reader } from "@/lib/chain/node";
import { ethPrice, nearPrice, openedPools, quoteInside, stateOf } from "@/lib/chain/pools";
import { change, check, type Brief } from "@/lib/night/accounts";
import type { Fact } from "@/lib/night/facts";
import { runNight, type Tools } from "@/lib/night/run";
import { memoryStore } from "@/lib/server/store";
import { ME, oneNight, timeOf, TOKEN, user, type World } from "@t/world";

/* A line may say "the same", "none" or "no" only when the chain proves it. Every case here once gave a wrong line. */
const NIGHT = "2026-09-20";
const E18 = 10n ** 18n;
const U = (n: number) => BigInt(Math.round(n * 1e6));
const MAX = 2n ** 256n - 1n;
const MAX160 = 2n ** 160n - 1n;
const ID = (n: number) => `0x${(0xabc0 + n).toString(16).padStart(64, "0")}`;

async function facts(world: World, kind: "token" | "wallet"): Promise<Fact[]> {
  world.order();
  const store = memoryStore();
  const wish = check({ items: [{ kind, address: kind === "token" ? TOKEN : ME }], hour: 3, zone: "UTC", cap: LIMITS.nightChoices[3], on: true });
  assert.ok(typeof wish !== "string");
  await change(store, ME, wish, timeOf(world.head) * 1000 - 5 * 86_400_000);
  const t: Tools = { store, transport: world.transport, now: () => timeOf(world.head) * 1000, send: async () => 201 };
  await runNight(t, ME, NIGHT);
  const key = [...store.data.keys()].find((k) => k.startsWith("brief:"))!;
  const b = JSON.parse(store.data.get(key)!.v) as Brief;
  assert.deepEqual(b.left, []);
  return b.sections[0].facts;
}
const one = (f: Fact[], id: string) => f.find((x) => x.id === id)!;
/** Tokens in the main pool are moved out of the way, so that only the pools of a test count. */
function bare(): World {
  const w = oneNight();
  w.main = false;
  return w;
}

/* ---- the pool */

test("a pool opened and emptied in one night is never the same as at the start", async () => {
  const w = bare();
  w.pair2(1_300_000, "add", 1_000_000n * E18, U(1_000));
  w.pair2(1_400_000, "trade", -900_000n * E18, U(74_140));
  w.pair2(1_500_000, "remove", -99_999n * E18, U(-75_139.99));
  const f = await facts(w, "token");
  const l = one(f, "liquidity");
  assert.equal(l.state, "changed");
  assert.doesNotMatch(l.text, /same/);
  assert.match(l.text, /empty or did not exist at the start/);
  assert.match(l.text, /highest it held 75,140 USDG/);
  assert.match(l.text, /aken out: 75,140/);
  assert.doesNotMatch(one(f, "price").text, /costs/, "a pool with one cent in it gives no price");
});

test("a v4 pool that was filled and emptied in one night shows what it held", async () => {
  const w = bare();
  w.open4(1_300_000, ID(1), 2);
  w.liquid4(1_300_001, ID(1), 1, 4, 10n ** 17n);
  w.swap4(1_400_000, ID(1), 1_000n * E18, U(2_100), 2.2);
  w.liquid4(1_500_000, ID(1), 1, 4, -(10n ** 17n));
  const l = one(await facts(w, "token"), "liquidity");
  assert.equal(l.state, "changed");
  assert.match(l.text, /holds 0 USDG\. It was empty or did not exist at the start\./);
  assert.match(l.text, /At its highest it held [\d,.]+ USDG/);
});

test("a pool that is full again in the morning, after it was drained at night, is a change", async () => {
  const w = bare();
  w.pair2(1_000, "add", 10_000n * E18, U(50_000));
  w.pair2(1_300_000, "remove", -9_999n * E18, U(-49_995));
  w.pair2(1_600_000, "add", 9_999n * E18, U(49_995));
  const l = one(await facts(w, "token"), "liquidity");
  assert.equal(l.state, "changed");
  assert.match(l.text, /lowest it held 5 USDG/);
});

test("a large pool that was drained is named, also when another pool gives the price", async () => {
  const w = oneNight();
  w.pair2(1_000, "add", 2_000_000n * E18, U(4_000_000));
  w.pair2(1_300_000, "remove", -1_999_990n * E18, U(-3_999_980));
  const l = one(await facts(w, "token"), "liquidity");
  assert.match(l.text, /^The main pool holds 816,912 USDG/);
  assert.match(l.text, /Another pool fell from 4,000,000 USDG to 20 USDG/);
});

test("a pool nobody touched is the same, and only then", async () => {
  const w = bare();
  w.pair2(1_000, "add", 10_000n * E18, U(50_000));
  const f = await facts(w, "token");
  assert.equal(one(f, "liquidity").text, "The main pool holds 50,000 USDG, the same as at the start.");
  assert.equal(one(f, "liquidity").state, "same");
  assert.equal(one(f, "price").state, "same");
});

/* ---- the price */

test("the start price of a v2 pool is the price of the pool, not of the last trade", async () => {
  const w = bare();
  w.pair2(1_000, "add", 1_000_000n * E18, U(1_000_000));
  // One large trade before the window: it paid about 1.10 on average and left the pool at 1.21.
  w.pair2(500_000, "trade", -90_909n * E18 - 909_090_909_090_909_091n, U(100_000));
  w.pair2(1_500_000, "trade", -(E18 / 100n), U(0.0121));
  const p = one(await facts(w, "token"), "price");
  assert.match(p.text, /less than 0\.01%/);
  assert.match(p.text, /1\.21 USDG/);
});

test("planted pools with a few dollars do not set the price, however deep they look or how much they trade", async () => {
  const w = oneNight();
  for (let i = 1; i <= 70; i++) {
    w.open4(1_000_000, ID(i), 100);
    w.liquid4(1_000_001, ID(i), 99.99, 100.02, 10n ** 17n);
    w.swap4(1_100_000, ID(i), 1n, 1n, 100);
    w.swap4(1_900_000 + i, ID(i), 1_000n * E18, U(100_000), 100);
  }
  const f = await facts(w, "token");
  assert.match(one(f, "price").text, /costs 2\.12 USDG, up 6\.0% from 2 USDG at the start/);
  assert.match(one(f, "liquidity").text, /^The main pool holds 816,912 USDG/);
});

test("money near the price is worked out from marks as well as from every change of a position", async () => {
  const w = oneNight();
  w.open4(1_000_000, ID(1), 100);
  w.liquid4(1_000_001, ID(1), 99, 101, 5n * 10n ** 15n);
  w.liquid4(1_000_002, ID(1), 95, 98, 3n * 10n ** 15n, user(67));
  const r = new Reader(50, w.transport);
  const pools = await openedPools(r, TOKEN, 1, w.head);
  const look = await stateOf(r, pools, w.head);
  const [near] = await nearPrice(r, pools, look, w.head);
  const changes = await r.logs({ address: PLACE.poolManager, topics: [topic("v4Modify"), ID(1)] }, 1, w.head);
  assert.ok(near && near !== "empty" && look[0] && look[0] !== "empty");
  const inside = quoteInside(changes, w.head, near.price, true)!;
  assert.ok(Math.abs(near.depth / inside - 1) < 1e-3, `${near.depth} ${inside}`);
  assert.ok(look[0].depth > 50 * near.depth, "it looks far deeper than it is");
});

test("two pools with real money and different prices give no single price", async () => {
  const w = oneNight();
  w.pair2(1_000, "add", 100_000n * E18, U(300_000));
  const p = one(await facts(w, "token"), "price");
  assert.equal(p.state, "unread");
  assert.match(p.text, /do not agree/);
  assert.match(p.text, /2\.12 USDG/);
  assert.match(p.text, /3 USDG/);
});

test("two pools that agree give the price of the one with the most money", async () => {
  const w = oneNight();
  w.pair2(1_000, "add", 100_000n * E18, U(212_000));
  assert.match(one(await facts(w, "token"), "price").text, /costs 2\.12 USDG, up 6\.0%/);
});

test("an old dollar price of ETH is not used, and the age of a good one is known", async () => {
  const w = oneNight();
  const ask = () => ethPrice(new Reader(5, w.transport), { number: w.head, time: timeOf(w.head) });
  w.feedAge = 5_400;
  assert.deepEqual(await ask(), { usd: 3000, age: 5_400 });
  w.feedAge = 200_000;
  assert.equal(await ask(), null);
});

/* ---- the contract and the supply */

test("a contract made in the window is new, not different", async () => {
  const w = bare();
  w.logs = w.logs.filter((l) => l.address !== TOKEN || Number(l.blockNumber) > 1_200_000);
  w.born = 1_250_000;
  const c = one(await facts(w, "token"), "contract");
  assert.match(c.text, /created in this window/);
  assert.doesNotMatch(c.text, /different/);
});

test("a supply that changed without an event is not called unchanged", async () => {
  const w = oneNight();
  w.logs = w.logs.filter((l) => Number(l.blockNumber) !== 1_600_000);
  w.hidden = { block: 1_650_000, amount: 5_000n * E18 };
  const s = one(await facts(w, "token"), "supply");
  assert.equal(s.state, "changed");
  assert.match(s.text, /do not explain/);
});

test("who joined is asked of the contract at both ends, not worked out from events that may be wrong", async () => {
  const w = oneNight();
  const before = one(await facts(w, "token"), "holders");
  assert.match(before.text, /^3 wallets joined and 1 wallet left/);
  // One of the three held something all along that no event ever told of.
  const joined = [...new Set(w.logs.filter((l) => l.address === TOKEN && l.topics[0] === topic("transfer")).map((l) => `0x${l.topics[2].slice(26)}`))].find((a) => w.balance(TOKEN, a, w.head - 700_000) === 0n && w.balance(TOKEN, a, w.head) > 0n)!;
  w.odd = { who: joined, until: w.head - 5_000, amount: 7n * E18 };
  assert.match(one(await facts(w, "token"), "holders").text, /^2 wallets joined and 1 wallet left/);
  w.noArchive = true;
  assert.equal(one(await facts(w, "token"), "holders").state, "unread");
});

test("without old states nothing is said about an unchanged supply", async () => {
  const w = oneNight();
  w.logs = w.logs.filter((l) => Number(l.blockNumber) !== 1_600_000);
  w.noArchive = true;
  const s = one(await facts(w, "token"), "supply");
  assert.equal(s.state, "unread");
});

/* ---- the wallet */

test("approvals through Permit2 are listed with their amount and end", async () => {
  const w = oneNight();
  w.logs = w.logs.filter((l) => l.topics[1] !== `0x${ME.slice(2).padStart(64, "0")}` || Number(l.blockNumber) < 1_710_000);
  w.permit2(1_500_000, TOKEN, user(20), MAX160, 1_801_026_191);
  w.permit2(1_500_010, PLACE.usdg, user(21), U(25), 1_801_026_191);
  const a = one(await facts(w, "wallet"), "approvals");
  assert.equal(a.state, "changed");
  assert.match(a.text, /Permit2/);
  assert.match(a.text, /0x0000…a014 for an unlimited amount of/);
  assert.match(a.text, /0x0000…a015 for 25 of USDG/);
  assert.match(a.text, /2027-01-27/);
  assert.doesNotMatch(a.text, /no approval/i);
});

test("a Permit2 approval that was closed again is not open", async () => {
  const w = oneNight();
  w.permit2(1_500_000, TOKEN, user(20), MAX160, 1_801_026_191);
  w.lockdown2(1_600_000, TOKEN, user(20));
  const a = one(await facts(w, "wallet"), "approvals");
  assert.doesNotMatch(a.text, /0x0000…a014 for/);
});

test("no approval is only said when token events and Permit2 were both read", async () => {
  const quiet = () => {
    const w = oneNight();
    w.logs = w.logs.filter((l) => ![1_710_000, 1_720_000].includes(Number(l.blockNumber)));
    return w;
  };
  assert.equal(one(await facts(quiet(), "wallet"), "approvals").state, "same");
  const w = quiet();
  w.refuse = (f) => f.address === "0x000000000022d473030f116ddee9f6b43ac78ba3";
  const a = one(await facts(w, "wallet"), "approvals");
  assert.equal(a.state, "unread");
  assert.match(a.text, /Permit2 could not be read/);
});

test("false events of strange tokens are not told as deeds of the wallet, and real approvals stay visible", async () => {
  const w = oneNight();
  const fake = (n: number) => `0x${(0xf000 + n).toString(16).padStart(40, "0")}`;
  for (let i = 0; i < 40; i++) {
    w.fakes.add(fake(i));
    w.by(w.approve(1_730_000 + i, fake(i), user(8), MAX), user(66));
    w.by(w.move(1_740_000 + i, fake(i), ME, user(50), 10n ** 24n), user(66));
  }
  const f = await facts(w, "wallet");
  const a = one(f, "approvals");
  assert.match(a.text, /It allowed 0x0000…a008 for an unlimited amount of USDG/);
  assert.doesNotMatch(a.text, /0x0000…f0/);
  assert.match(a.text, /40 more approval events/);
  assert.match(JSON.stringify(a.raw), /0x000000000000000000000000000000000000f027/, "all of them are in the file");
  const g = one(f, "given");
  assert.match(g.text, /212 USDG/);
  assert.doesNotMatch(g.text, /1,000,000/);
});

test("a move the wallet did not send itself is said to be one", async () => {
  const w = oneNight();
  w.by(w.move(1_740_000, PLACE.usdg, ME, user(50), U(1_000)), user(66));
  const g = one(await facts(w, "wallet"), "given");
  assert.equal(g.state, "changed");
  assert.match(g.text, /did not send/);
});

test("dust sent to a wallet does not hide its approvals and outgoing tokens", async () => {
  const w = oneNight();
  for (let i = 0; i < 6_100; i++) w.move(1_300_000 + i, `0x${"ee".repeat(20)}`, user(1), ME, 1n);
  const f = await facts(w, "wallet");
  assert.match(one(f, "approvals").text, /It allowed 0x0000…a008/);
  assert.match(one(f, "given").text, /212 USDG/);
  assert.equal(one(f, "received").state, "unread");
});

test("a name chosen by a token stands in quotes or not at all", async () => {
  const w = oneNight();
  w.symbol = "SAFE-gold.app";
  const t = await facts(w, "token");
  assert.doesNotMatch(JSON.stringify(t), /SAFE/i);
  const f = await facts(w, "wallet");
  assert.doesNotMatch(JSON.stringify(f).replaceAll('\\"SAFEgoldapp\\"', ""), /SAFE/i);
  assert.match(one(f, "received").text, /"SAFEgoldapp"/);
});
