import { keccak256 } from "viem";
import { DEAD, PLACE, SPAN_ONE_CONTRACT, topic, ZERO } from "@/config/places";
import { addressAt, addressIn, at, pad, signedAt, topicOf, word } from "@/lib/chain/abi";
import { ReadError, type Log, type Reader } from "@/lib/chain/node";

/*
 * Where a token trades against ETH or USDG: Uniswap v2, v3 and v4 on this chain. The pools come from the exchange's own contracts, never from a
 * price site. Other exchanges and other pairs are not read, and the report says so.
 */
export type Pool = {
  kind: "v2" | "v3" | "v4";
  /** v4 pools live inside the pool manager and are told apart by `id`. */
  place: string;
  id: string | null;
  quote: "ETH" | "USDG";
  quoteToken: string;
  tokenFirst: boolean;
  feePpm: number;
  /** v4: the block it was opened in, and the price it was opened with. */
  since?: number;
  first?: number;
  /** v4: how far apart the prices are at which positions can begin and end. */
  spacing?: number;
};
export const QUOTE_DECIMALS = { ETH: 18, USDG: 6 } as const;
const FEES = [100, 500, 3000, 10000];
const DYNAMIC_FEE = 0x800000;

/** v4 pools opened in a range of blocks. The caller keeps the list, because a pool never moves. */
export async function openedPools(r: Reader, token: string, from: number, to: number): Promise<Pool[]> {
  const own = topicOf(token);
  const [a, b] = await Promise.all([r.logs({ address: PLACE.poolManager, topics: [topic("v4Init"), null, own] }, from, to, 2_000), r.logs({ address: PLACE.poolManager, topics: [topic("v4Init"), null, null, own] }, from, to, 2_000)]);
  return [...a, ...b].flatMap((l): Pool[] => {
    const [c0, c1] = [addressIn(l.topics[2]), addressIn(l.topics[3])];
    const tokenFirst = c0 === token;
    const other = tokenFirst ? c1 : c0;
    const quote = other === PLACE.usdg ? "USDG" : other === PLACE.weth || other === ZERO ? "ETH" : null;
    const fee = Number(at(l.data, 0));
    return quote ? [{ kind: "v4", place: PLACE.poolManager, id: l.topics[1], quote, quoteToken: other, tokenFirst, feePpm: fee === DYNAMIC_FEE ? -1 : fee, since: Number(l.blockNumber), spacing: Number(at(l.data, 1)), first: priceOf(at(l.data, 3), tokenFirst) }] : [];
  });
}

/** v2 and v3 pools, asked from the two factories by name. */
export async function factoryPools(r: Reader, token: string, block: number): Promise<Pool[]> {
  const quotes = [["ETH", PLACE.weth], ["USDG", PLACE.usdg]] as const;
  const asks = quotes.flatMap(([quote, q]) => [...FEES.map((fee) => ({ quote, q, fee, kind: "v3" as const, to: PLACE.v3Factory, data: `0x1698ee82${pad(token)}${pad(q)}${word(fee)}` })), { quote, q, fee: 3000, kind: "v2" as const, to: PLACE.v2Factory, data: `0xe6a43905${pad(token)}${pad(q)}` }]);
  const got = await r.calls(asks, block);
  return asks.flatMap((x, i): Pool[] => {
    const g = got[i];
    if (!g) throw new ReadError("The exchange did not answer", "down");
    const place = addressAt(g, 0);
    return place === ZERO || x.q === token ? [] : [{ kind: x.kind, place, id: null, quote: x.quote, quoteToken: x.q, tokenFirst: token < x.q, feePpm: x.fee }];
  });
}

const slotOf = (id: string) => BigInt(keccak256(`0x${id.slice(2)}${word(6)}`));
const RATIO = 2 ** 96;
/** Quote per token between raw amounts, from the square root price of the pool. */
export const priceOf = (sqrt: bigint, tokenFirst: boolean) => {
  const p = (Number(sqrt) / RATIO) ** 2;
  return tokenFirst ? p : 1 / p;
};
export type Now = { price: number; /** Quote units near the current price. For v4 this is only how deep the pool looks, until `nearPrice` has worked out the money. */ depth: number; /** v4: the liquidity in use and the tick of the price. */ l?: bigint; tick?: number };
/** "empty": the contract answered, and the pool has no price (never started, or nothing inside a v2 pool). null: it could not be read. */
export type State = Now | "empty" | null;
export async function stateOf(r: Reader, pools: Pool[], block: number, old = false): Promise<State[]> {
  const got = await r.calls(
    pools.flatMap((p) =>
      p.kind === "v4"
        ? [{ to: p.place, data: `0xdbd035ff${word(32)}${word(2)}${word(slotOf(p.id!))}${word(slotOf(p.id!) + 3n)}` }, { to: p.place, data: "0x" }]
        : p.kind === "v3"
          ? [{ to: p.place, data: "0x3850c7bd" }, { to: p.place, data: "0x1a686502" }]
          : [{ to: p.place, data: "0x0902f1ac" }, { to: p.place, data: "0x" }],
    ),
    block,
    old,
  );
  return pools.map((p, i) => {
    const [a, b] = [got[i * 2], got[i * 2 + 1]];
    if (a === null) return null;
    if (a === "0x") return "empty"; // There was no contract at this block.
    if (p.kind === "v2") {
      const [x, y] = [Number(at(a, 0)), Number(at(a, 1))];
      return x && y ? { price: p.tokenFirst ? y / x : x / y, depth: p.tokenFirst ? y : x } : "empty";
    }
    const sqrt = p.kind === "v4" ? at(a, 2) & ((1n << 160n) - 1n) : at(a, 0);
    if (!sqrt) return "empty";
    if (p.kind === "v3" && (!b || b === "0x")) return null;
    const liquidity = p.kind === "v4" ? at(a, 3) & ((1n << 128n) - 1n) : at(b!, 0);
    const root = Number(sqrt) / RATIO;
    return { price: priceOf(sqrt, p.tokenFirst), depth: p.tokenFirst ? Number(liquidity) * root : Number(liquidity) / root, ...(p.kind === "v4" ? { l: liquidity, tick: Number(BigInt.asIntN(24, at(a, 2) >> 160n)) } : {}) };
  });
}

/*
 * How deep a v4 pool looks says little: a position over one tiny step of the price looks a thousand times deeper than the money in it. So the money
 * within about 18% of the price is worked out from the marks where positions begin and end. That takes two rounds of questions for all pools together.
 */
const REACH = 2_000;
const MARKS = 60;
const child = (key: number, base: bigint) => BigInt(keccak256(`0x${word(key)}${word(base)}`));
async function slots(r: Reader, list: bigint[], block: number, old: boolean): Promise<(bigint | null)[]> {
  const parts = Array.from({ length: Math.ceil(list.length / 20) }, (_, i) => list.slice(i * 20, i * 20 + 20));
  const got = await r.calls(parts.map((x) => ({ to: PLACE.poolManager, data: `0xdbd035ff${word(32)}${word(x.length)}${x.map(word).join("")}` })), block, old);
  return parts.flatMap((x, i) => x.map((_, k) => (got[i] && got[i]!.length >= 2 + 64 * (2 + x.length) ? at(got[i]!, 2 + k) : null)));
}
/** Puts the money near the price in place of the look. A pool that cannot be worked out keeps its look. */
export async function nearPrice(r: Reader, pools: Pool[], states: State[], block: number, old = false): Promise<State[]> {
  const jobs = pools.flatMap((p, i) => {
    const s = states[i];
    if (p.kind !== "v4" || !p.spacing || !s || s === "empty" || !s.l || s.tick === undefined) return [];
    // The first token of a pool waits above the price, the second one below it.
    const here = Math.floor(s.tick / p.spacing);
    const far = Math.ceil(REACH / p.spacing);
    const [lo, hi] = p.tokenFirst ? [here - far, here] : [here + 1, here + 1 + far];
    const words = Array.from({ length: (hi >> 8) - (lo >> 8) + 1 }, (_, k) => (lo >> 8) + k);
    return [{ p, i, s, l: s.l, lo, hi, words, base: slotOf(p.id!) }];
  });
  if (!jobs.length) return states;
  const maps = await slots(r, jobs.flatMap((j) => j.words.map((w) => child(w, j.base + 5n))), block, old);
  let n = 0;
  const marked = jobs.map((j) => {
    let whole = true;
    const marks: number[] = [];
    for (const w of j.words) {
      const map = maps[n++];
      if (map === null) whole = false;
      else for (let b = 0; map >> BigInt(b); b++) if ((map >> BigInt(b)) & 1n && w * 256 + b >= j.lo && w * 256 + b <= j.hi) marks.push(w * 256 + b);
    }
    if (j.p.tokenFirst) marks.reverse();
    return { ...j, marks, whole: whole && marks.length <= MARKS };
  }).filter((j) => j.whole);
  const infos = await slots(r, marked.flatMap((j) => j.marks.map((m) => child(m * j.p.spacing!, j.base + 4n))), block, old);
  n = 0;
  const out = [...states];
  for (const { p, i, s, l, marks } of marked) {
    let [sum, use, from, whole] = [0, l, rootOf(s.price, p.tokenFirst), true];
    const step = (to: number) => {
      const a = Math.min(from, to);
      const b = Math.max(from, to);
      sum += Number(use) * (p.tokenFirst ? b - a : 1 / a - 1 / b);
      from = to;
    };
    for (const m of marks) {
      const info = infos[n++];
      if (info === null) whole = false;
      else {
        step(1.0001 ** ((m * p.spacing!) / 2));
        const net = BigInt.asIntN(128, info >> 128n);
        use += p.tokenFirst ? -net : net;
      }
    }
    step(1.0001 ** ((s.tick! + (p.tokenFirst ? -REACH : REACH)) / 2));
    if (whole && use >= 0n && sum >= 0) out[i] = { ...s, depth: sum };
  }
  return out;
}

export type Trade = { block: number; index: number; tx: string; /** Tokens the pool gave out (positive) or took in (negative). */ out: bigint; /** Quote the pool took in, or gave out when negative. */ paid: bigint; price: number };
const swapTopic = { v2: topic("v2Swap"), v3: topic("v3Swap"), v4: topic("v4Swap") };

export async function trades(r: Reader, p: Pool, from: number, to: number, max: number): Promise<Trade[]> {
  const list = await r.logs({ address: p.place, topics: p.kind === "v4" ? [swapTopic.v4, p.id!] : [swapTopic[p.kind]] }, from, to, max);
  return list.map((l) => tradeOf(p, l));
}
export function tradeOf(p: Pool, l: Log): Trade {
  const own = { block: Number(l.blockNumber), index: Number(l.logIndex), tx: l.transactionHash };
  if (p.kind === "v2") {
    const [in0, in1, out0, out1] = [0, 1, 2, 3].map((i) => at(l.data, i));
    const [d0, d1] = [in0 - out0, in1 - out1];
    const [token, quote] = p.tokenFirst ? [d0, d1] : [d1, d0];
    return { ...own, out: -token, paid: quote, price: token ? Math.abs(Number(quote) / Number(token)) : NaN };
  }
  // v3 counts what the pool gets, v4 what the trader gets.
  const sign = p.kind === "v3" ? 1n : -1n;
  const [d0, d1] = [signedAt(l.data, 0) * sign, signedAt(l.data, 1) * sign];
  const [token, quote] = p.tokenFirst ? [d0, d1] : [d1, d0];
  return { ...own, out: -token, paid: quote, price: priceOf(at(l.data, 2), p.tokenFirst) };
}

/** The price a pool had at a block, from its own events: the reserves after the last change of a v2 pool, the price after the last trade of the others. */
export async function priceBefore(r: Reader, p: Pool, block: number): Promise<number | null> {
  for (let span = 200_000, to = block; to > 0 && span <= 9_000_000; to -= span, span *= 6) {
    const from = Math.max(1, to - span + 1);
    const last = p.kind === "v2" ? (await r.logs({ address: p.place, topics: [topic("v2Sync")] }, from, to, 9_000)).at(-1) : null;
    if (last) {
      const [x, y] = [Number(at(last.data, 0)), Number(at(last.data, 1))];
      return x && y ? (p.tokenFirst ? y / x : x / y) : null;
    }
    const hit = p.kind === "v2" ? null : (await trades(r, p, from, to, 9_000)).at(-1);
    if (hit) return hit.price;
  }
  return null;
}

/**
 * Trades added up per transaction. A transaction that buys and sells back in the same pool moves nothing in the end, and anybody can make any amount
 * of those for a small fee, so only what is left of each transaction counts.
 */
export function netVolume(list: Trade[]) {
  const byTx = new Map<string, { out: bigint; paid: bigint; gross: bigint }>();
  for (const t of list) {
    const x = byTx.get(t.tx) ?? { out: 0n, paid: 0n, gross: 0n };
    byTx.set(t.tx, { out: x.out + t.out, paid: x.paid + t.paid, gross: x.gross + (t.paid < 0n ? -t.paid : t.paid) });
  }
  let [volume, gross, left] = [0n, 0n, 0n];
  for (const x of byTx.values()) {
    volume += x.paid < 0n ? -x.paid : x.paid;
    gross += x.gross;
    left += x.out;
  }
  return { transactions: byTx.size, volume, circled: gross - volume, /** Tokens that left the pool in the end. */ left };
}

/* ---- money inside v4 pools: worked out from every change of a position and the price. Floating point: good to about ten digits. */
type Position = { lower: number; upper: number; l: bigint };
const changeOf = (c: Log) => {
  const [lower, upper] = [Number(signedAt(c.data, 0)), Number(signedAt(c.data, 1))];
  return { block: Number(c.blockNumber), index: Number(c.logIndex), key: `${c.topics[2]}${word(at(c.data, 3))}${lower}:${upper}`, lower, upper, l: signedAt(c.data, 2) };
};
/** Quote in a position at a square root price of the first token in the second. */
function quoteIn(x: { lower: number; upper: number }, l: number, root: number, tokenFirst: boolean) {
  const [a, b] = [1.0001 ** (x.lower / 2), 1.0001 ** (x.upper / 2)];
  const p = Math.min(Math.max(root, a), b);
  return l * (tokenFirst ? p - a : 1 / p - 1 / b);
}
const rootOf = (price: number, tokenFirst: boolean) => Math.sqrt(tokenFirst ? price : 1 / price);
const total = (open: Map<string, Position>, root: number, tokenFirst: boolean) => {
  let sum = 0;
  for (const x of open.values()) sum += quoteIn(x, Number(x.l), root, tokenFirst);
  return sum;
};
/** null when the changes make no sense, for example when more was taken out than ever put in. */
function change(open: Map<string, Position>, c: ReturnType<typeof changeOf>): boolean {
  const l = (open.get(c.key)?.l ?? 0n) + c.l;
  if (l < 0n) return false;
  if (l === 0n) open.delete(c.key);
  else open.set(c.key, { lower: c.lower, upper: c.upper, l });
  return true;
}
export function quoteInside(changes: Log[], upTo: number, price: number, tokenFirst: boolean): number | null {
  const open = new Map<string, Position>();
  for (const c of changes.map(changeOf)) {
    if (c.block > upTo) break;
    if (!change(open, c)) return null;
  }
  return total(open, rootOf(price, tokenFirst), tokenFirst);
}
/** What a pool held along the way: highest, lowest, and liquidity put in and taken out, all in quote units. */
export type Path = { high: number; low: number; added: number; removed: number };
const WORK = 30_000_000;
export function pathInside(changes: Log[], list: Trade[], after: number, start: number, price: number, tokenFirst: boolean): Path | null {
  const open = new Map<string, Position>();
  const all = changes.map(changeOf);
  let i = 0;
  for (; i < all.length && all[i].block <= after; i++) if (!change(open, all[i])) return null;
  const events = [...all.slice(i), ...list].sort((x, y) => x.block - y.block || x.index - y.index);
  if (events.length * (open.size + all.length - i) > WORK) return null;
  const path: Path = { high: start, low: start, added: 0, removed: 0 };
  let root = rootOf(price, tokenFirst);
  for (const e of events) {
    if ("price" in e) root = rootOf(e.price, tokenFirst);
    else {
      const part = quoteIn(e, Math.abs(Number(e.l)), root, tokenFirst);
      if (e.l < 0n) path.removed += part;
      else path.added += part;
      if (!change(open, e)) return null;
    }
    const held = total(open, root, tokenFirst);
    path.high = Math.max(path.high, held);
    path.low = Math.min(path.low, held);
  }
  return path;
}

/* ---- money inside all pools of a token, at both ends of a window */
/** Pools with at least this part of the money of the largest one matter for the price. */
export const COUNTS = 0.1;
export type Held = { was: number | null; now: number | null; /** v4: every change of a position. */ changes?: Log[] };
/** v4 pools are measured one by one, because the node takes one pool per question. These many questions at most, and a few of them for pools that look too small to matter. */
const QUESTIONS = 60;
const SPARE = 8;
/** `worth` makes amounts of different quotes comparable. A v4 pool that was not measured keeps null: it is unknown, never empty. */
export async function moneyIn(r: Reader, pools: Pool[], start: State[], end: State[], from: number, to: number, quiet: <T>(run: () => Promise<T>) => Promise<T | null>, worth: (p: Pool, raw: number) => number): Promise<Held[]> {
  const out: Held[] = pools.map(() => ({ was: null, now: null }));
  const plain = pools.map((p, i) => ({ p, i })).filter((x) => x.p.kind !== "v4");
  const asks = plain.map(({ p }) => ({ to: p.quoteToken, data: `0x70a08231${pad(p.place)}` }));
  let most = 0;
  const saw = (p: Pool, h: Held) => (most = Math.max(most, h.now === null ? 0 : worth(p, h.now)));
  if (asks.length) {
    const [now, was] = await Promise.all([quiet(() => r.calls(asks, to)), quiet(() => r.calls(asks, from, true))]);
    plain.forEach(({ p, i }, k) => {
      out[i] = { now: now?.[k] ? Number(at(now[k]!, 0)) : null, was: was?.[k] ? Number(at(was[k]!, 0)) : null };
      if (end[i] && end[i] !== "empty") saw(p, out[i]);
    });
  }
  const depth = (s: State, p: Pool) => (s && s !== "empty" ? worth(p, s.depth) : 0);
  // Deepest first; among equals the oldest, because planted pools are young.
  const four = pools.map((p, i) => ({ p, i, deep: Math.max(depth(end[i], p), depth(start[i], p)) })).filter((x) => x.p.kind === "v4").sort((x, y) => y.deep - x.deep || (x.p.since ?? 0) - (y.p.since ?? 0));
  const measure = async ({ p, i }: (typeof four)[number]) => {
    const changes = await quiet(() => r.logs({ address: PLACE.poolManager, topics: [topic("v4Modify"), p.id!] }, p.since ?? 1, to, 20_000));
    if (!changes) return;
    const inside = (s: State, block: number) => (s === null ? null : s === "empty" ? 0 : quoteInside(changes, block, s.price, p.tokenFirst));
    out[i] = { was: inside(start[i], from), now: inside(end[i], to), changes };
    if (end[i] !== "empty") saw(p, out[i]);
  };
  let [left, spare] = [QUESTIONS, SPARE];
  for (let k = 0; k < four.length && left > 0; ) {
    const batch: typeof four = [];
    while (batch.length < 3 && k < four.length) {
      const cost = Math.ceil((to - (four[k].p.since ?? 1) + 1) / SPAN_ONE_CONTRACT);
      const small = four[k].deep === 0 || four[k].deep < COUNTS * most;
      if (small && spare < cost) {
        k++; // Too old to look at for so little. A younger one may still fit.
        continue;
      }
      if (small) spare -= cost;
      left -= cost;
      batch.push(four[k++]);
    }
    await Promise.all(batch.map(measure));
  }
  return out;
}

/** Dollars for one ETH from Chainlink at a block, and how old that price was; null when it cannot be read or is older than a day. */
export async function ethPrice(r: Reader, block: { number: number; time: number }): Promise<{ usd: number; age: number } | null> {
  const [d] = await r.calls([{ to: PLACE.ethUsd, data: "0xfeaf968c" }], block.number);
  if (!d || d.length < 2 + 64 * 5) return null;
  const [usd, age] = [Number(signedAt(d, 1)) / 1e8, block.time - Number(at(d, 3))];
  return usd > 0 && age <= 90_000 ? { usd, age: Math.max(0, age) } : null;
}
export const poolName = (p: Pool) => `Uniswap ${p.kind} pool with ${p.quote}${p.feePpm > 0 ? `, ${p.feePpm / 10_000}% fee` : ""}`;
export const nobody = (a: string) => a === ZERO || a === DEAD;
