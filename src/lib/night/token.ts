import { keccak256 } from "viem";
import { LIMITS } from "@/config/limits";
import { DEAD, KNOWN, PLACE, topic, ZERO } from "@/config/places";
import { shortAddress } from "@/config/brand";
import { addressAt, addressIn, at, cleanTicker, pad, stringOf, topicOf } from "@/lib/chain/abi";
import { attempt, ReadError, type Log, type Reader } from "@/lib/chain/node";
import { COUNTS, ethPrice, factoryPools, moneyIn, netVolume, nearPrice, nobody, openedPools, pathInside, poolName, priceBefore, QUOTE_DECIMALS, quoteInside, stateOf, trades, type Held, type Path, type Pool, type State, type Trade } from "@/lib/chain/pools";
import { amount, count, figure, percent, src, unread, type Fact, type Source, type Window } from "@/lib/night/facts";

/* What changed around one token between two blocks. Every sentence is built here, from chain reads alone. */

/** Kept between nights: things that never change, or that the next night compares with. */
export type TokenMemory = { pools?: Pool[]; poolsTo?: number; tooLong?: boolean; state?: Contract & { block: number } };
export type Contract = { code: string; next: string; admin: string; beacon: string; beaconTo: string; owner: string; paused: string };
export type TokenMeta = { /** What the token calls itself; "" when it has no readable name. */ symbol: string; decimals: number; supply: bigint };

const SLOT = {
  implementation: "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc",
  admin: "0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103",
  beacon: "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50",
};
const NONE = "none";
const NO_CODE = keccak256("0x");
/** Pools are remembered up to this number. A token with more of them is searched anew each time, so that none is ever forgotten. */
const REMEMBERED = 200;

export async function meta(r: Reader, token: string, block: number): Promise<TokenMeta | null> {
  const [s, d, t] = await r.calls(["0x95d89b41", "0x313ce567", "0x18160ddd"].map((data) => ({ to: token, data })), block);
  if (!t || t.length < 66 || !d || d.length < 66) return null;
  const decimals = at(d, 0);
  if (decimals > 36n) return null;
  return { symbol: cleanTicker(s ? stringOf(s) : ""), decimals: Number(decimals), supply: at(t, 0) };
}

/** Who and what stands behind the contract at one block. `none` where the contract has no such thing. */
export async function contractAt(r: Reader, token: string, block: number, old = false): Promise<Contract> {
  const tag = `0x${block.toString(16)}`;
  const [code, next, admin, beacon] = await Promise.all([r.ask<string>("eth_getCode", [token, tag], old), ...[SLOT.implementation, SLOT.admin, SLOT.beacon].map((s) => r.ask<string>("eth_getStorageAt", [token, s, tag], old))]);
  const known = (w: string) => (/^0x0*$/.test(w) ? NONE : addressIn(w));
  const b = known(beacon);
  const [owner, paused, to] = await r.calls([{ to: token, data: "0x8da5cb5b" }, { to: token, data: "0x5c975abb" }, ...(b === NONE ? [] : [{ to: b, data: "0x5c60da1b" }])], block, old);
  return {
    code: keccak256(code as `0x${string}`),
    next: known(next),
    admin: known(admin),
    beacon: b,
    beaconTo: to && to.length >= 66 ? addressAt(to, 0) : NONE,
    owner: owner && owner.length === 66 ? addressAt(owner, 0) : NONE,
    paused: paused && paused.length === 66 ? (at(paused, 0) ? "yes" : "no") : NONE,
  };
}
const PART: Record<keyof Contract, string> = { code: "the contract code", next: "the code behind the proxy", admin: "the proxy admin", beacon: "the beacon", beaconTo: "the code behind the beacon", owner: "the owner", paused: "the pause switch" };

type Move = { from: string; to: string; value: bigint; block: number; tx: string };
const moveOf = (l: Log): Move => ({ from: addressIn(l.topics[1]), to: addressIn(l.topics[2]), value: at(l.data, 0), block: Number(l.blockNumber), tx: l.transactionHash });
const plain = (l: Log) => l.topics.length === 3 && l.data.length >= 66;

export async function tokenFacts(r: Reader, token: string, m: TokenMeta, w: Window, memory: TokenMemory): Promise<{ facts: Fact[]; memory: TokenMemory }> {
  const [a, b] = [w.from.number, w.to.number];
  const facts: Fact[] = [];
  const keep: TokenMemory = { ...memory };
  // The name of a token is chosen by strangers, so it stays out of the sentences unless it is one of the few written in our own list.
  const name = KNOWN[token] ?? null;
  const show = (v: bigint) => `${amount(v, m.decimals)} ${name ?? "tokens"}`;
  const share = (v: bigint) => (m.supply > 0n ? `${figure(Number((v * 10n ** 9n) / m.supply) / 1e7)}% of the supply` : "");
  const own = src.token(token, "token page");

  /* Pools, price, trading and depth */
  const pools = await attempt(async () => {
    const [named, opened] = await Promise.all([factoryPools(r, token, b), openedPools(r, token, (memory.poolsTo ?? 0) + 1, b)]);
    const ids = new Set(opened.map((p) => p.id));
    const four = [...(memory.pools ?? []).filter((p) => !ids.has(p.id)), ...opened];
    [keep.pools, keep.poolsTo] = four.length > REMEMBERED ? [undefined, undefined] : [four, b];
    return [...named, ...four];
  });
  let parts = new Set<string>([PLACE.poolManager]);
  if (!pools) facts.push(unread("price", "Price", "The pools of this token could not be read tonight, so there is no price.", b));
  else {
    parts = new Set([PLACE.poolManager, ...pools.map((p) => p.place)]);
    facts.push(...(await poolFacts(r, pools, m, name, w)));
  }

  /* Transfers: supply, large moves and holders */
  const all = await attempt(() => r.logs({ address: token, topics: [topic("transfer")] }, a + 1, b, LIMITS.transfers));
  if (!all) facts.push(unread("transfers", "Transfers", `This token had more than ${LIMITS.transfers.toLocaleString("en-US")} transfers in this window, or the node refused them. Large moves, new supply and holders are left out.`, b));
  else {
    const moves = all.filter(plain).map(moveOf).filter((x) => x.value > 0n);
    if (!all.every(plain)) facts.push(unread("transfers", "Transfers", "This token writes some of its transfers in an unusual form. Large moves, new supply and holders are left out.", b));
    else {
      const [then] = (await attempt(() => r.calls([{ to: token, data: "0x18160ddd" }], a, true))) ?? [null];
      facts.push(supplyFact(moves, m, then === null ? null : then === "0x" ? 0n : at(then, 0), w, show, own));
      facts.push(moveFact(moves, b, parts, show, share, own));
      facts.push(await holderFact(r, token, moves, m, [a, b], own));
    }
  }

  /* The contract itself */
  const now = await attempt(() => contractAt(r, token, b));
  // A state saved by an earlier night is used when it is as old as this window; otherwise a node with old states is asked.
  const saved = memory.state?.block === a ? memory.state : null;
  const was = saved ?? (now && (await attempt(() => contractAt(r, token, a, true))));
  if (now) keep.state = { ...now, block: b };
  if (!now || !was) facts.push(unread("contract", "Contract", `${now ? "The contract as it was at the start of the window" : "The contract"} could not be read, so nothing is said about changes of owner or code.`, b));
  else {
    const keys = (Object.keys(PART) as (keyof Contract)[]).filter((k) => now[k] !== was[k]);
    const say = (k: keyof Contract) => (k === "code" ? "the contract code is different" : k === "paused" ? `the pause switch went from "${was[k]}" to "${now[k]}"` : `${PART[k]} went from ${was[k] === NONE ? "none" : shortAddress(was[k])} to ${now[k] === NONE ? "none" : shortAddress(now[k])}`);
    const made = was.code === NO_CODE && now.code !== NO_CODE;
    const owned = now.owner === NONE ? "it names no owner" : `its owner is ${now.owner === ZERO ? "nobody" : shortAddress(now.owner)}`;
    const text = made ? `The contract was created in this window; ${owned}` : keys.map(say).join("; ");
    facts.push({
      id: "contract",
      label: "Contract",
      text: keys.length ? `${text[0].toUpperCase()}${text.slice(1)}.` : `Same code${now.owner === NONE ? ", and the contract names no owner" : `, same owner (${now.owner === ZERO ? "nobody" : shortAddress(now.owner)})`}${now.paused === NONE ? "" : now.paused === "yes" ? ", and it is paused" : ", and it is not paused"}.`,
      state: keys.length ? "changed" : "same",
      block: b,
      how: `Code, proxy slots, owner() and paused() at both blocks. ${saved ? "The earlier values were saved by the night before." : "The earlier values came from a node that keeps old states."}`,
      sources: [src.address(token), src.block(a), src.block(b)],
      raw: Object.fromEntries((Object.keys(PART) as (keyof Contract)[]).flatMap((k) => [[`${k}.was`, was[k]], [`${k}.now`, now[k]]])),
    });
  }
  return { facts, memory: keep };
}

/** Less than this in a pool is no price: one cent moves it anywhere. */
const ENOUGH = { ETH: 0.05, USDG: 100 } as const;
/** Pools that hold at least a tenth of the largest one (COUNTS) must agree with it, within this factor. */
const APART = 1.05;
type Row = { p: Pool; end: State; start: State; held: Held };

async function poolFacts(r: Reader, pools: Pool[], m: TokenMeta, name: string | null, w: Window): Promise<Fact[]> {
  const [a, b] = [w.from.number, w.to.number];
  const asked: Source[] = [src.address(PLACE.v3Factory, "v3 factory"), src.address(PLACE.poolManager, "v4 pool manager")];
  if (!pools.length) return [{ id: "price", label: "Price", text: "No Uniswap pool with ETH or USDG was found for this token.", state: "same", block: b, how: "Asked the Uniswap v2, v3 and v4 contracts on this chain.", sources: asked }];
  const [end, start, eth] = await Promise.all([attempt(async () => nearPrice(r, pools, await stateOf(r, pools, b), b)), attempt(async () => nearPrice(r, pools, await stateOf(r, pools, a, true), a, true)), attempt(() => ethPrice(r, w.to))]);
  if (!end) return [unread("price", "Price", "The pools of this token did not answer tonight, so there is no price.", b)];
  const mixed = new Set(pools.map((p) => p.quote)).size > 1;
  if (mixed && !eth) return [unread("price", "Price", "The dollar price of ETH could not be read, so pools with ETH and pools with USDG could not be compared. No price is given.", b, "The Chainlink ETH/USD price was missing or more than a day old.")];
  /** Dollars, or plain units of the one quote when nothing has to be compared. */
  const worth = (p: Pool, raw: number) => (raw / 10 ** QUOTE_DECIMALS[p.quote]) * (p.quote === "ETH" ? (eth?.usd ?? 1) : 1);
  const money = await moneyIn(r, pools, start ?? pools.map(() => null), end, a, b, attempt, worth);
  const rows: Row[] = pools.map((p, i) => ({ p, end: end[i], start: start ? start[i] : null, held: money[i] }));
  const skipped = rows.filter((x) => x.held.now === null).length;
  const enough = (p: Pool, raw: number | null) => raw !== null && raw / 10 ** QUOTE_DECIMALS[p.quote] >= ENOUGH[p.quote];
  const priced = (x: Row): x is Row & { end: { price: number; depth: number } } => x.end !== null && x.end !== "empty" && x.end.depth > 0;
  const size = (x: Row) => Math.max(x.held.now === null ? 0 : worth(x.p, x.held.now), x.held.was === null ? 0 : worth(x.p, x.held.was));

  /* The pool with the most money speaks for the token. How deep a pool looks and how much it trades can both be made up for a few cents. */
  const sized = rows.filter(priced).filter((x) => enough(x.p, x.held.now)).sort((x, y) => worth(y.p, y.held.now!) - worth(x.p, x.held.now!));
  const top = sized[0];
  if (!top && rows.every((x) => x.held.now === null)) return [unread("price", "Price", "The money inside the pools of this token could not be read, so there is no price.", b), unread("liquidity", "Pool", "The money inside the pools of this token could not be read tonight.", b)];
  const main: Row = top ?? rows.reduce((x, y) => (size(y) > size(x) || (size(y) === size(x) && (y.held.changes?.length ?? 0) > (x.held.changes?.length ?? 0)) ? y : x));
  const { p } = main;
  const q = QUOTE_DECIMALS[p.quote];
  const unit = (price: number, of = p) => price * 10 ** (m.decimals - QUOTE_DECIMALS[of.quote]);
  const one = name ? `One ${name}` : "One token";
  const pool = src.address(p.place, p.kind === "v4" ? "v4 pool manager" : "pool");
  const rest = pools.length - 1;
  const sources = [pool, src.block(a), src.block(b)];
  const n = (v: number, of = p) => `${figure(v / 10 ** QUOTE_DECIMALS[of.quote])} ${of.quote}`;
  const facts: Fact[] = [];
  const list = await attempt(() => trades(r, p, a + 1, b, 9_000));
  const opened = p.since !== undefined && p.since > a;
  // The price at the start is the price of the pool itself. The price somebody paid in its last trade is another number.
  const fromEvents = main.start === null && !opened ? await attempt(() => priceBefore(r, p, a)) : null;
  const p0 = main.start && main.start !== "empty" ? main.start.price : fromEvents;
  const chosen = `${poolName(p)}${rest ? `, the one with the most ETH or USDG among ${skipped ? `the ${count(rest + 1 - skipped, "pool")} that ${rest + 1 - skipped === 1 ? "was" : "were"} measured. ${skipped} more ${skipped === 1 ? "was" : "were"} not measured: too little near the price, too many pools, or no answer` : `${count(rest + 1, "pool")} of this token`}` : ""}`;

  /* Price */
  const usdOf = (x: { p: Pool; end: { price: number } }) => worth(x.p, x.end.price);
  const rival = top && rows.filter(priced).find((x) => {
    const far = Math.max(usdOf(x) / usdOf(top), usdOf(top) / usdOf(x)) > APART;
    // Where the money could not be read, the most it can hold near its price counts.
    return x !== top && far && worth(x.p, x.held.now ?? x.end.depth) >= COUNTS * worth(top.p, top.held.now!);
  });
  const asleep = top && rows.find((x) => !priced(x) && x.held.now !== null && COUNTS * worth(x.p, x.held.now) > worth(top.p, top.held.now!));
  const noPrice = (text: string, how: string) => facts.push({ ...unread("price", "Price", text, b, how), sources });
  if (!top) noPrice(rows.some((x) => priced(x) && x.held.now === null) ? "There is no price: the money in some pools could not be read, and the others hold too little." : `There is no price: no pool of this token holds at least ${ENOUGH.ETH} ETH or ${ENOUGH.USDG} USDG.`, "In a pool with almost nothing inside, any price can be set for a few cents.");
  else if (rival) noPrice(`The pools do not agree, so no single price is given. ${one} costs ${figure(unit(top.end.price))} ${p.quote} in the pool with the most money and ${figure(unit(rival.end.price, rival.p))} ${rival.p.quote} in another one.`, `Pools that hold at least a tenth of the largest one have to agree within ${Math.round((APART - 1) * 100)}%.`);
  else if (asleep) noPrice("Most of the money lies in a pool that has no price right now, so none is given.", "The largest pool holds nothing near its price.");
  else {
    const now = top.end.price;
    const dollars = p.quote === "ETH" && eth ? ` (about $${figure(unit(now) * eth.usd)})` : "";
    const costs = `${one} costs ${figure(unit(now))} ${p.quote}${dollars}`;
    const how = `${chosen}. Its price at the last block against its price at the first one${fromEvents === null ? ", read from a node that keeps old states" : ", taken from its last event before the window"}.${dollars ? ` The dollar value uses the Chainlink price of ETH, which was ${count(Math.round(eth!.age / 60), "minute")} old.` : ""}`;
    const raw = { pool: p.place, id: p.id ?? "", kind: p.kind, now: String(now) };
    const small = main.held.was !== null && !enough(p, main.held.was);
    if (opened || main.start === "empty" || small) facts.push({ id: "price", label: "Price", text: `${costs}. ${small && !opened && main.start !== "empty" ? "At the start this pool held too little for a price" : "At the start this pool had no price"}, so there is nothing to compare with.`, state: "changed", block: b, how, sources, raw });
    else if (p0 === null) facts.push({ id: "price", label: "Price", text: `${costs}. The price at the start could not be read.`, state: "unread", block: b, how, sources, raw });
    else {
      const same = now === p0;
      const dir = now > p0 ? "up" : "down";
      facts.push({ id: "price", label: "Price", text: same ? `${costs}, the same as at the start.` : `${costs}, ${dir} ${percent(now, p0)} from ${figure(unit(p0))} ${p.quote} at the start.`, state: same ? "same" : "changed", ...(same ? {} : { dir }), block: b, how, sources, raw: { ...raw, was: String(p0) } });
    }
  }

  /* Trading */
  if (!list) facts.push(unread("trading", "Trading", "This pool had too many trades to read, or the node refused them.", b));
  else {
    const v = netVolume(list);
    const flow = v.left === 0n ? "" : ` In the end ${amount(v.left < 0n ? -v.left : v.left, m.decimals)} ${name ?? "tokens"} ${v.left > 0n ? "left" : "entered"} the pool.`;
    const circled = v.circled * 100n > v.volume ? ` Another ${amount(v.circled, q)} ${p.quote} went in and out within single transactions and is not counted.` : "";
    const short = `${count(v.transactions, "transaction")} traded ${amount(v.volume, q)} ${p.quote} in the main pool.`;
    facts.push({
      id: "trading", label: "Trading",
      text: list.length ? `${short}${flow}${circled}` : "Nobody traded in the main pool.", ...(list.length ? { short } : {}),
      state: list.length ? "changed" : "same", block: b,
      how: `Every swap event of one pool, added up per transaction: ${chosen}.`,
      sources: [pool, ...(list.length ? [src.tx(list[0].tx, "first trade"), src.tx(list.at(-1)!.tx, "last trade")] : [])],
      raw: { ...(top && !rival && !asleep ? {} : { pool: p.place, id: p.id ?? "", kind: p.kind }), swaps: String(list.length), transactions: String(v.transactions), volume: String(v.volume), circled: String(v.circled), left: String(v.left) },
    });
  }

  /* Money in the pool: both ends, and everything in between */
  const inside = await insideOf(r, main, list, p0, a, b);
  if (inside.now === null) facts.push(unread("liquidity", "Pool", "The amount inside the main pool could not be read tonight.", b));
  else {
    const { now, was, path } = inside;
    const parts = [`The main pool holds ${n(now)}`];
    if (was === null) parts[0] += "; the amount at the start could not be read";
    else if (was === 0 && (now > 0 || path?.high)) parts.push("It was empty or did not exist at the start");
    else if (was === now) parts[0] += path ? ", the same as at the start" : " at both ends of the window";
    else parts[0] += `, ${now > was ? "up" : "down"} ${percent(now, was)} from ${n(was)}`;
    const ends = [now, was ?? now];
    const swung = path !== null && (path.high > 1.1 * Math.max(...ends) || path.low < 0.9 * Math.min(...ends));
    if (path && path.high > 1.1 * Math.max(...ends)) parts.push(`At its highest it held ${n(path.high)}`);
    if (path && path.low < 0.9 * Math.min(...ends)) parts.push(`At its lowest it held ${n(path.low)}`);
    if (path?.added) parts.push(`Liquidity added: ${n(path.added)}`);
    if (path?.removed) parts.push(`Taken out: ${n(path.removed)}`);
    if (!path) parts.push("What happened in between could not be read");
    // A pool that was emptied tonight no longer gives the price, but it is what a reader has to know.
    const most = Math.max(...rows.map((x) => (x.held.was === null ? 0 : worth(x.p, x.held.was))));
    const fell = rows.filter((x) => x !== main && x.held.was !== null && x.held.now !== null && enough(x.p, x.held.was) && x.held.now < x.held.was / 2 && worth(x.p, x.held.was) >= COUNTS * most).sort((x, y) => size(y) - size(x))[0];
    if (fell) parts.push(`Another pool fell from ${n(fell.held.was!, fell.p)} to ${n(fell.held.now!, fell.p)}`);
    const missing = rows.filter((x) => x !== main && (x.held.was === null || x.held.now === null)).length;
    const moved = (was !== null && was !== now) || swung || Boolean(path?.added || path?.removed) || Boolean(fell);
    facts.push({
      id: "liquidity", label: "Pool", text: `${parts.join(". ")}.`,
      state: moved ? "changed" : was === null || !path ? "unread" : "same",
      ...(was !== null && was !== now ? { dir: now > was ? ("up" as const) : ("down" as const) } : {}), block: b,
      how: `${chosen}. ${inside.how}${rest ? ` The other pools are only compared at both ends${missing ? `, and ${count(missing, "pool")} ${missing === 1 ? "was" : "were"} not` : ""}.` : ""}`,
      sources, raw: { pool: p.place, kind: p.kind, quote: p.quoteToken, now: inside.raw?.now ?? String(now), was: inside.raw?.was ?? String(was), ...(path ? { high: String(path.high), low: String(path.low), added: String(path.added), removed: String(path.removed) } : {}) },
    });
  }
  return facts;
}

type Inside = { now: number | null; was: number | null; path: Path | null; how: string; raw?: { now: string; was: string } };
async function insideOf(r: Reader, { p, held, end }: Row, list: Trade[] | null, p0: number | null, a: number, b: number): Promise<Inside> {
  if (p.kind === "v4") {
    const how = "Worked out from every change of a position and the price. Fees that wait inside are not counted.";
    const { changes } = held;
    if (!changes || held.now === null || end === null) return { now: held.now, was: held.was, path: null, how };
    const was = held.was ?? (p0 === null ? null : quoteInside(changes, a, p0, p.tokenFirst));
    const from = p0 ?? p.first ?? (end === "empty" ? null : end.price);
    return { now: held.now, was, path: was === null || from === null || !list ? null : pathInside(changes, list, a, was, from, p.tokenFirst), how };
  }
  const how = `The pool's ${p.quote} balance at the last block, and every ${p.quote} transfer in or out of it back to the start.`;
  const got = await attempt(async () => {
    // One kind of event per question: the node takes no lists over a range this long.
    const [more, less] = p.kind === "v2" ? (["v2Mint", "v2Burn"] as const) : (["v3Mint", "v3Burn"] as const);
    const [balance, ins, outs, up, down] = await Promise.all([
      r.calls([{ to: p.quoteToken, data: `0x70a08231${pad(p.place)}` }], b),
      r.logs({ address: p.quoteToken, topics: [topic("transfer"), null, topicOf(p.place)] }, a + 1, b, 12_000),
      r.logs({ address: p.quoteToken, topics: [topic("transfer"), topicOf(p.place)] }, a + 1, b, 12_000),
      r.logs({ address: p.place, topics: [topic(more)] }, a + 1, b, 12_000),
      r.logs({ address: p.place, topics: [topic(less)] }, a + 1, b, 12_000),
    ]);
    if (!balance[0] || balance[0].length < 66) throw new ReadError("The balance did not come back", "refused");
    return { now: at(balance[0], 0), ins, outs, liquid: [...up, ...down] };
  });
  if (!got) return { ...held, path: null, how: `The pool's ${p.quote} balance at both blocks. Its transfers in between were too many or did not come back.` };
  const steps = [...got.ins.map((l) => ({ l, v: at(l.data, 0) })), ...got.outs.map((l) => ({ l, v: -at(l.data, 0) }))].sort((x, y) => Number(x.l.blockNumber) - Number(y.l.blockNumber) || Number(x.l.logIndex) - Number(y.l.logIndex));
  const was = got.now - steps.reduce((s, x) => s + x.v, 0n);
  // Both ways must meet. If they do not, the transfers are not the whole story.
  if (was < 0n || (held.was !== null && Number(was) !== held.was)) return { ...held, path: null, how: `The pool's ${p.quote} balance at both blocks. Its transfers do not explain the difference.` };
  let [balance, high, low] = [was, was, was];
  for (const x of steps) {
    balance += x.v;
    if (balance > high) high = balance;
    if (balance < low) low = balance;
  }
  // v2 writes both amounts first; v3 writes the liquidity before them, and in Mint the sender before that.
  const quoteAt = p.tokenFirst ? 1 : 0;
  const sum = (event: "v2Mint" | "v2Burn" | "v3Mint" | "v3Burn", skip: number) => got.liquid.filter((l) => l.topics[0] === topic(event)).reduce((s, l) => s + at(l.data, skip + quoteAt), 0n);
  const [added, removed] = p.kind === "v2" ? [sum("v2Mint", 0), sum("v2Burn", 0)] : [sum("v3Mint", 2), sum("v3Burn", 1)];
  return { now: Number(got.now), was: Number(was), how, raw: { now: String(got.now), was: String(was) }, path: { high: Number(high), low: Number(low), added: Number(added), removed: Number(removed) } };
}

/** New and burned tokens from the events, held against totalSupply() at both ends. A contract can change its supply without telling anybody. */
function supplyFact(moves: Move[], m: TokenMeta, then: bigint | null, w: Window, show: (v: bigint) => string, own: Source): Fact {
  const sum = (list: Move[]) => list.reduce((s, x) => s + x.value, 0n);
  const made = sum(moves.filter((x) => x.from === ZERO));
  const gone = sum(moves.filter((x) => nobody(x.to)));
  const lost = sum(moves.filter((x) => x.to === ZERO));
  const parts = [made ? `Created: ${show(made)}` : "", gone ? `Burned: ${show(gone)}` : ""].filter(Boolean);
  const odd = then !== null && m.supply - then !== made - lost;
  if (odd) parts.push(`The supply went from ${show(then)} to ${show(m.supply)}, which its transfers do not explain`);
  else if (then === null) parts.push(`${parts.length ? "" : "No event tells of new or burned tokens. "}The supply is ${show(m.supply)}; the supply at the start could not be read`);
  else parts.push(`${parts.length ? "" : "No token was created or burned. "}The supply is ${show(m.supply)}`);
  const moved = Boolean(made || gone || odd);
  return {
    id: "supply", label: "Supply", text: `${parts.join(". ")}.`, state: moved ? "changed" : then === null ? "unread" : "same",
    ...(then !== null && m.supply !== then ? { dir: m.supply > then ? ("up" as const) : ("down" as const) } : {}), block: w.to.number,
    how: "Transfers from and to the empty address (and the common burn address), and totalSupply() at both blocks.",
    sources: [own, src.block(w.to.number)], raw: { created: String(made), burned: String(gone), supply: String(m.supply), ...(then === null ? {} : { before: String(then) }) },
  };
}
function moveFact(moves: Move[], b: number, parts: Set<string>, show: (v: bigint) => string, share: (v: bigint) => string, own: Source): Fact {
  // The same tokens can pass through several contracts in one trade. A transaction counts once, with its largest transfer.
  const byTx = new Map<string, Move>();
  for (const x of moves) if (x.from !== ZERO && !nobody(x.to) && x.value > (byTx.get(x.tx)?.value ?? 0n)) byTx.set(x.tx, x);
  const top = [...byTx.values()].sort((x, y) => (y.value > x.value ? 1 : y.value < x.value ? -1 : x.block - y.block)).slice(0, 3);
  const place = (x: string) => (parts.has(x) ? "an exchange pool" : shortAddress(x));
  if (!top.length) return { id: "large", label: "Largest moves", text: "No transfer between wallets.", state: "same", block: b, how: "Every Transfer event of the token.", sources: [own] };
  const say = (x: Move) => `${show(x.value)} from ${place(x.from)} to ${place(x.to)} (${share(x.value)})`;
  return {
    id: "large", label: "Largest moves", text: `The largest: ${top.map(say).join("; ")}.`, short: `The largest move: ${say(top[0])}.`, state: "changed", block: b, how: "The largest transfer of each transaction, then the top three.",
    sources: top.map((x, i) => src.tx(x.tx, `move ${i + 1}`)), raw: Object.fromEntries(top.flatMap((x, i) => [[`tx${i}`, x.tx], [`value${i}`, String(x.value)], [`from${i}`, x.from], [`to${i}`, x.to]])),
  };
}

/** Wallets that had none at the start and some at the end, and the other way round. The start is the end minus every transfer between. */
async function holderFact(r: Reader, token: string, moves: Move[], m: TokenMeta, [a, b]: [number, number], own: Source): Promise<Fact> {
  const net = new Map<string, bigint>();
  for (const x of moves) {
    net.set(x.from, (net.get(x.from) ?? 0n) - x.value);
    net.set(x.to, (net.get(x.to) ?? 0n) + x.value);
  }
  for (const x of [ZERO, DEAD]) net.delete(x);
  const wallets = [...net.keys()];
  if (!wallets.length) return { id: "holders", label: "Holders", text: "There was no transfer, so no wallet joined or left.", state: "same", block: b, how: "No transfer in this window.", sources: [own], raw: { joined: "0", left: "0", active: "0" } };
  if (wallets.length > LIMITS.wallets) return unread("holders", "Holders", `More than ${LIMITS.wallets.toLocaleString("en-US")} wallets moved this token, too many to compare one by one.`, b);
  // Both ends are asked of the contract. Its events alone are no proof: some tokens book other amounts than they announce.
  const asks = wallets.map((x) => ({ to: token, data: `0x70a08231${pad(x)}` }));
  const [got, first] = await Promise.all([attempt(() => r.calls(asks, b)), attempt(() => r.calls(asks, a, true))]);
  if (!got || !first || got.some((g) => !g || g.length < 66) || first.some((g) => !g || (g !== "0x" && g.length < 66))) return unread("holders", "Holders", "Some balances did not come back, so joined and left wallets are not counted.", b);
  let [joined, left, odd] = [0, 0, 0];
  wallets.forEach((x, i) => {
    const end = at(got[i]!, 0);
    const start = first[i] === "0x" ? 0n : at(first[i]!, 0); // No contract yet, so nobody held it.
    if (end - start !== net.get(x)) odd++;
    if (start === 0n && end > 0n) joined++;
    else if (start > 0n && end === 0n) left++;
  });
  const d = joined - left;
  return {
    id: "holders", label: "Holders",
    text: `${count(joined, "wallet")} joined and ${count(left, "wallet")} left, among ${count(wallets.length, "address", "addresses")} that moved it.`,
    state: joined || left ? "changed" : "same", ...(d ? { dir: d > 0 ? ("up" as const) : ("down" as const) } : {}), block: b,
    how: `Balance of each address at both blocks, asked of the token.${odd ? ` For ${count(odd, "address", "addresses")} the difference is not what the transfer events add up to.` : ""} The total number of holders is not counted. Contracts are included.`,
    sources: [own, src.block(a), src.block(b)], raw: { joined: String(joined), left: String(left), active: String(wallets.length), decimals: String(m.decimals) },
  };
}
