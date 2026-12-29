import http from "node:http";
import { keccak256 } from "viem";
import { PLACE, topic, ZERO } from "@/config/places";
import { at, hex, pad, signedAt, topicOf, word } from "@/lib/chain/abi";
import { ReadError, type Log, type Transport } from "@/lib/chain/node";

/*
 * A small chain in memory for the tests: one v3 pool against USDG, more pools on request, a token and wallets. Balances, supply and pool state are worked out from the
 * same events a report reads, by code that shares nothing with the report. Ten blocks a second.
 */
export const TOKEN = "0x1111111111111111111111111111111111111111";
export const POOL = "0x2222222222222222222222222222222222222222";
export const ME = "0x3333333333333333333333333333333333333333";
export const PAIR = "0x5555555555555555555555555555555555555555";
const PERMIT2 = "0x000000000022d473030f116ddee9f6b43ac78ba3";
const V4_INIT = "0xdd466e674ea557f56295e2d0218a125ea4b4f0f6f3307b95f85e6110838d6438";
const V4_MODIFY = "0xf208f4912782fd25c7f114ca3723a2d5dd6f3bcc3ac8db5af63baa85f711d5ec";
const V4_SWAP = "0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f";
const V2_SYNC = "0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1";
const V2_SWAP = "0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822";
const V2_MINT = "0x4c209b5fc8ad50758f13e2e1088ba56a560dff690a1c6fef26394f4c03821c4f";
const V2_BURN = "0xdccd412f0b1252819cb1fd330b93224ca42612892bb3f4f789976e6d81936496";
export const OWNER = "0x4444444444444444444444444444444444444444";
export const user = (n: number) => `0x${(0xa000 + n).toString(16).padStart(40, "0")}`;
const T0 = 1_790_000_000;
export const timeOf = (n: number) => T0 + Math.floor(n / 10);
const E18 = 10n ** 18n;
const Q96 = 2n ** 96n;

export class World {
  head = 2_000_000;
  logs: Log[] = [];
  owner = new Map<number, string>([[0, OWNER]]);
  eth = new Map<number, bigint>([[0, 5n * E18]]);
  nonce = new Map<number, number>([[0, 7]]);
  asked: string[] = [];
  /** Methods that fail from now on. */
  broken = new Set<string>();
  symbol = "TEST";
  /** The block in which the token contract was made. */
  born = 0;
  /** Contracts that write events but answer every question about balances and permissions with zero. */
  fakes = new Set<string>();
  /** Contracts whose permissions and balances cannot be asked for. */
  silent = new Set<string>();
  /** Seconds since the dollar price of ETH was set. */
  feedAge = 0;
  /** Tokens that appeared without any event. */
  hidden: { block: number; amount: bigint } | null = null;
  /** The node with old states does not answer. */
  noArchive = false;
  /** A contract that books other amounts than its events say, for one wallet up to a block. */
  odd: { who: string; until: number; amount: bigint } | null = null;
  /** Event questions that get no answer. */
  refuse: (f: { address?: string }) => boolean = () => false;
  /** Who sent a transaction. */
  sender = new Map<string, string>();
  /** Factory answer for the v2 pair of the token and USDG. */
  pair = false;
  /** Blocks from which on the main pool exists in the factory. */
  main = true;
  /** v3 liquidity: a full range that holds about 816,912 USDG at a price of 2.12. */
  liquidity = 56n * 10n ** 16n;
  private n = 0;

  private log(block: number, address: string, topics: string[], data: string, tx?: string) {
    this.logs.push({ address, topics, data, blockNumber: hex(block), logIndex: hex(this.n++), transactionHash: tx ?? keccak256(hex(this.n) as `0x${string}`) });
    return this.logs.at(-1)!.transactionHash;
  }
  /** Puts events that were added late into chain order. */
  order() {
    this.logs.sort((x, y) => Number(x.blockNumber) - Number(y.blockNumber) || Number(x.logIndex) - Number(y.logIndex));
  }
  /** Says that a transaction was sent by somebody else. */
  by(tx: string, who: string) {
    this.sender.set(tx, who);
    return tx;
  }
  private pools4 = new Map<string, true>();
  /** A v4 pool of the token (18 decimals, first) and USDG. */
  open4(block: number, id: string, price: number) {
    this.pools4.set(id, true);
    return this.log(block, PLACE.poolManager, [V4_INIT, id, topicOf(TOKEN), topicOf(PLACE.usdg)], `0x${word(0)}${word(1)}${word(0)}${word(sqrtOf(price))}${word(0)}`);
  }
  /** Liquidity between two prices; negative takes it out. */
  liquid4(block: number, id: string, low: number, high: number, l: bigint, who = user(66)) {
    return this.log(block, PLACE.poolManager, [V4_MODIFY, id, topicOf(who)], `0x${word(tickOf(low))}${word(tickOf(high))}${word(l)}${word(0)}`);
  }
  swap4(block: number, id: string, tokens: bigint, quote: bigint, price: number, tx?: string) {
    return this.log(block, PLACE.poolManager, [V4_SWAP, id, topicOf(user(66))], `0x${word(tokens)}${word(-quote)}${word(sqrtOf(price))}${word(this.active4(id, block))}${word(0)}${word(0)}`, tx);
  }
  /** What the pool manager keeps: price and tick, liquidity, the marks where positions begin and end, and the map of those marks. */
  private slots4(block: number) {
    const child = (key: number, base: bigint) => BigInt(keccak256(`0x${word(key)}${word(base)}`));
    const store = new Map<bigint, bigint>();
    for (const id of this.pools4.keys()) {
      const base = BigInt(keccak256(`0x${id.slice(2)}${word(6)}`));
      const sqrt = this.sqrt4(id, block);
      if (sqrt) store.set(base, sqrt | (BigInt.asUintN(24, BigInt(Math.floor(2 * Math.log(Number(sqrt) / 2 ** 96) / Math.log(1.0001)))) << 160n));
      store.set(base + 3n, this.active4(id, block));
      const marks = new Map<number, [bigint, bigint]>();
      for (const l of this.logs) if (l.address === PLACE.poolManager && l.topics[0] === V4_MODIFY && l.topics[1] === id && Number(l.blockNumber) <= block) {
        const v = signedAt(l.data, 2);
        for (const [t, sign] of [[Number(signedAt(l.data, 0)), 1n], [Number(signedAt(l.data, 1)), -1n]] as const) {
          const [gross, net] = marks.get(t) ?? [0n, 0n];
          marks.set(t, [gross + v, net + sign * v]);
        }
      }
      for (const [t, [gross, net]] of marks) if (gross) {
        store.set(child(t, base + 4n), gross | (BigInt.asUintN(128, net) << 128n));
        const m = child(t >> 8, base + 5n);
        store.set(m, (store.get(m) ?? 0n) | (1n << BigInt(t & 255)));
      }
    }
    return store;
  }
  private sqrt4(id: string, block: number) {
    const l = this.logs.filter((x) => x.address === PLACE.poolManager && x.topics[1] === id && x.topics[0] !== V4_MODIFY && Number(x.blockNumber) <= block).at(-1);
    return l ? at(l.data, l.topics[0] === V4_INIT ? 3 : 2) : 0n;
  }
  private active4(id: string, block: number) {
    const s = Number(this.sqrt4(id, block)) / 2 ** 96;
    let sum = 0n;
    for (const l of this.logs) {
      if (l.topics[0] !== V4_MODIFY || l.topics[1] !== id || Number(l.blockNumber) > block) continue;
      const [a, b, v] = [0, 1, 2].map((i) => BigInt.asIntN(256, at(l.data, i)));
      if (1.0001 ** (Number(a) / 2) <= s && s < 1.0001 ** (Number(b) / 2)) sum += v;
    }
    return sum;
  }
  /** v2 pair: tokens and USDG move in (positive) or out, as liquidity or as a trade. */
  pair2(block: number, kind: "add" | "remove" | "trade", tokens: bigint, quote: bigint) {
    const abs = (n: bigint) => (n < 0n ? -n : n);
    const h = this.log(block, PAIR, ["0x00"], "0x");
    for (const [t, v] of [[TOKEN, tokens], [PLACE.usdg, quote]] as const) if (v) this.move(block, t, v > 0n ? user(70) : PAIR, v > 0n ? PAIR : user(70), abs(v), h);
    const [x, y] = [this.balance(TOKEN, PAIR, block), this.balance(PLACE.usdg, PAIR, block)];
    this.log(block, PAIR, [V2_SYNC], `0x${word(x)}${word(y)}`, h);
    if (kind === "trade") this.log(block, PAIR, [V2_SWAP, topicOf(user(70)), topicOf(user(70))], `0x${word(tokens > 0n ? tokens : 0n)}${word(quote > 0n ? quote : 0n)}${word(tokens < 0n ? -tokens : 0n)}${word(quote < 0n ? -quote : 0n)}`, h);
    else this.log(block, PAIR, kind === "add" ? [V2_MINT, topicOf(user(70))] : [V2_BURN, topicOf(user(70)), topicOf(user(70))], `0x${word(abs(tokens))}${word(abs(quote))}`, h);
    this.pair = true;
    return h;
  }
  permit2(block: number, token: string, spender: string, amount: bigint, until: number) {
    return this.log(block, PERMIT2, ["0xc6a377bfc4eb120024a8ac08eef205be16b817020812c73223e81d1bdb9708ec", topicOf(ME), topicOf(token), topicOf(spender)], `0x${word(amount)}${word(until)}${word(0)}`);
  }
  lockdown2(block: number, token: string, spender: string) {
    return this.log(block, PERMIT2, ["0x89b1add15eff56b3dfe299ad94e01f2b52fbcb80ae1a3baea6ae8c04cb2b98a4", topicOf(ME)], `0x${pad(token)}${pad(spender)}`);
  }
  private allowed2(data: string, block: number) {
    const [token, spender] = [1, 2].map((i) => `0x${word(at(`0x${data.slice(10)}`, i))}`);
    let out = [0n, 0n];
    for (const l of this.logs) {
      if (l.address !== PERMIT2 || Number(l.blockNumber) > block) continue;
      if (l.topics.length === 4 && l.topics[2] === token && l.topics[3] === spender) out = [at(l.data, 0), at(l.data, 1)];
      if (l.topics.length === 2 && `0x${word(at(l.data, 0))}` === token && `0x${word(at(l.data, 1))}` === spender) out = [0n, out[1]];
    }
    return `0x${word(out[0])}${word(out[1])}${word(0)}`;
  }
  private allowed(token: string, data: string, block: number) {
    const [owner, spender] = [0, 1].map((i) => `0x${word(at(`0x${data.slice(10)}`, i))}`);
    const l = this.logs.filter((x) => x.address === token && x.topics[0] === topic("approval") && x.topics.length === 3 && x.topics[1] === owner && x.topics[2] === spender && Number(x.blockNumber) <= block).at(-1);
    return l ? at(l.data, 0) : 0n;
  }
  move(block: number, token: string, from: string, to: string, value: bigint, tx?: string) {
    const h = this.log(block, token, [topic("transfer"), topicOf(from), topicOf(to)], `0x${word(value)}`, tx);
    if (!tx) this.sender.set(h, from);
    return h;
  }
  approve(block: number, token: string, spender: string, value: bigint) {
    return this.by(this.log(block, token, [topic("approval"), topicOf(ME), topicOf(spender)], `0x${word(value)}`), ME);
  }
  /** Somebody gets `tokens` from the pool for `quote`, at a price in USDG per token. Negative: the other way. */
  swap(block: number, who: string, tokens: bigint, quote: bigint, price: number, tx?: string) {
    const h = tokens > 0n ? this.move(block, TOKEN, POOL, who, tokens, tx) : this.move(block, TOKEN, who, POOL, -tokens, tx);
    if (quote > 0n) this.move(block, PLACE.usdg, who, POOL, quote, h);
    else this.move(block, PLACE.usdg, POOL, who, -quote, h);
    this.log(block, POOL, [topic("v3Swap"), topicOf(who), topicOf(who)], `0x${word(-tokens)}${word(quote)}${word(sqrtOf(price))}${word(this.liquidity)}${word(0)}`, h);
    this.sender.set(h, who);
    return h;
  }
  private latest<T>(m: Map<number, T>, block: number): T {
    return [...m].filter(([b]) => b <= block).sort((x, y) => y[0] - x[0])[0][1];
  }
  balance(token: string, who: string, block: number) {
    let s = 0n;
    for (const l of this.logs) {
      if (l.address !== token || l.topics[0] !== topic("transfer") || Number(l.blockNumber) > block) continue;
      if (l.topics[2] === topicOf(who)) s += BigInt(l.data);
      if (l.topics[1] === topicOf(who)) s -= BigInt(l.data);
    }
    return s;
  }
  supply(block: number) {
    return -this.balance(TOKEN, ZERO, block) + (this.hidden && block >= this.hidden.block ? this.hidden.amount : 0n);
  }
  private call(to: string, data: string, block: number): string | null {
    const s = data.slice(0, 10);
    const arg = `0x${data.slice(34, 74)}`;
    if (to === PLACE.multicall) {
      const n = Number(at(`0x${data.slice(10)}`, 1));
      const body = `0x${data.slice(10)}`;
      const items = Array.from({ length: n }, (_, i) => {
        const start = 2 + Number(at(body, 2 + i)) / 32;
        const size = Number(at(body, start + 3));
        const from = 2 + (start + 4) * 64;
        const r = this.call(`0x${word(at(body, start)).slice(24)}`, `0x${body.slice(from, from + size * 2)}`, block);
        const d = (r ?? "0x").slice(2);
        return word(r === null ? 0 : 1) + word(64) + word(d.length / 2) + d.padEnd(Math.ceil(d.length / 64) * 64, "0");
      });
      let offset = n * 32;
      const heads = items.map((t) => { const h = word(offset); offset += t.length / 2; return h; });
      return `0x${word(32)}${word(n)}${heads.join("")}${items.join("")}`;
    }
    if (to === PLACE.v3Factory) return `0x${data.slice(34, 74) === TOKEN.slice(2) && data.slice(98, 138) === PLACE.usdg.slice(2) && this.main && Number(`0x${data.slice(138)}`) === 3000 ? pad(POOL) : word(0)}`;
    if (to === PLACE.v2Factory) return `0x${this.pair && data.slice(34, 74) === TOKEN.slice(2) && data.slice(98, 138) === PLACE.usdg.slice(2) ? pad(PAIR) : word(0)}`;
    if (to === PERMIT2) return this.allowed2(data, block);
    if (to === PAIR && s === "0x0902f1ac") {
      const l = this.logs.filter((x) => x.address === PAIR && x.topics[0] === V2_SYNC && Number(x.blockNumber) <= block).at(-1);
      // A contract that did not exist yet answers with nothing at all.
      return l ? `${l.data}${word(0)}` : "0x";
    }
    if (to === PLACE.poolManager && s === "0xdbd035ff") {
      const asked = `0x${data.slice(10)}`;
      const count = Number(at(asked, 1));
      const store = this.slots4(block);
      return `0x${word(32)}${word(count)}${Array.from({ length: count }, (_, i) => word(store.get(at(asked, 2 + i)) ?? 0n)).join("")}`;
    }
    if (this.silent.has(to)) return null;
    if (s === "0xdd62ed3e") return `0x${word(this.fakes.has(to) ? 0n : this.allowed(to, data, block))}`;
    if (s === "0x70a08231" && this.fakes.has(to)) return `0x${word(0)}`;
    if (to === PLACE.ethUsd) return `0x${word(1)}${word(3000n * 10n ** 8n)}${word(0)}${word(timeOf(block) - this.feedAge)}${word(1)}`;
    if (to === POOL && s === "0x3850c7bd") {
      const last = this.logs.filter((l) => l.address === POOL && l.topics[0] === topic("v3Swap") && Number(l.blockNumber) <= block).at(-1);
      return last ? `0x${word(at(last.data, 2))}${word(0)}` : `0x${word(0)}${word(0)}`;
    }
    if (to === POOL && s === "0x1a686502") return `0x${word(this.liquidity)}`;
    if (s === "0x70a08231") return `0x${word(this.balance(to, arg, block) + (to === TOKEN && this.odd?.who === arg && block < this.odd.until ? this.odd.amount : 0n))}`;
    if (s === "0x95d89b41") { const h = Buffer.from(this.symbol).toString("hex"); return `0x${word(32)}${word(h.length / 2)}${h.padEnd(Math.ceil(h.length / 64) * 64, "0")}`; }
    if (s === "0x313ce567") return `0x${word(to === PLACE.usdg ? 6 : 18)}`;
    if (to !== TOKEN) return null;
    if (block < this.born) return "0x";
    if (s === "0x18160ddd") return `0x${word(this.supply(block))}`;
    if (s === "0x8da5cb5b") return `0x${pad(this.latest(this.owner, block))}`;
    return null;
  }
  transport: Transport = async (method, params, old) => {
    this.asked.push(method);
    if (this.broken.has(method)) throw new ReadError("down", "down");
    const num = (t: unknown) => (t === "latest" ? this.head : Number(t));
    if (method === "eth_getBlockByNumber") return { number: hex(num(params[0])), timestamp: hex(timeOf(num(params[0]))) };
    if (method === "eth_getLogs") {
      const f = params[0] as { address?: string; topics: (string | string[] | null)[]; fromBlock: string; toBlock: string };
      if (this.refuse(f)) throw new ReadError("down", "down");
      // Like the real node: a list of values in one position is only taken over a short range.
      if (f.topics.some((t) => Array.isArray(t) && t.length > 1) && Number(f.toBlock) - Number(f.fromBlock) >= 100_000) throw new ReadError("Too many events", "toomany");
      const got = this.logs.filter((l) => (!f.address || l.address === f.address) && l.topics[0] !== "0x00" && Number(l.blockNumber) >= Number(f.fromBlock) && Number(l.blockNumber) <= Number(f.toBlock) && f.topics.every((t, i) => t === null || (Array.isArray(t) ? t.includes(l.topics[i]) : t === l.topics[i])));
      if (got.length > 1_000) throw new ReadError("Too many events", "toomany");
      return got;
    }
    if (method === "eth_getTransactionByHash") {
      const known = this.logs.some((l) => l.transactionHash === params[0]);
      return known ? { hash: params[0], from: this.sender.get(params[0] as string) ?? user(66) } : null;
    }
    const block = num(params.at(-1));
    if (old && this.noArchive) throw new ReadError("down", "down");
    // Like the real node: old states are only on the archive.
    if (!old && block < this.head - 5_000) throw new ReadError("no old state", "refused");
    if (method === "eth_call") {
      const c = params[0] as { to: string; data: string };
      const r = this.call(c.to, c.data, block);
      if (r === null) throw new ReadError("reverted", "reverted");
      return r;
    }
    if (method === "eth_getCode") return params[0] === TOKEN && block < this.born ? "0x" : "0x6001";
    if (method === "eth_getStorageAt") return `0x${word(0)}`;
    if (method === "eth_getBalance") return hex(this.latest(this.eth, block));
    if (method === "eth_getTransactionCount") return hex(this.latest(this.nonce, block));
    throw new Error(method);
  };
  /** The same chain as a JSON-RPC server, for a whole site under test. */
  listen(port: number): Promise<http.Server> {
    const s = http.createServer((req, res) => {
      let b = "";
      req.on("data", (c) => (b += c)).on("end", async () => {
        const q = JSON.parse(b) as { method: string; params: unknown[] };
        const old = req.url === "/archive";
        const out = await this.transport(q.method, q.params, old).then((result) => ({ result }), (e: Error & { kind?: string }) => ({ error: e.kind === "reverted" ? { code: 3, message: "execution reverted" } : e.kind === "toomany" ? { code: -32000, message: "logs matched by query exceeds limit of 10000" } : { code: -32000, message: "historical state is not available" } }));
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: 1, ...out }));
      });
    });
    return new Promise((r) => s.listen(port, "127.0.0.1", () => r(s)));
  }
}
/** Square root price of the pool; the token (18 decimals) sorts before USDG (6). */
function sqrtOf(price: number): bigint {
  const raw = Math.sqrt(price * 1e-12);
  return (BigInt(Math.round(raw * 1e18)) * Q96) / E18;
}
const tickOf = (price: number) => Math.round(Math.log(price * 1e-12) / Math.log(1.0001));
const T = (n: number) => BigInt(n) * E18;
const U = (n: number) => BigInt(Math.round(n * 1e6));

/** A quiet past, then one night with known events. The window of a report at the head is the last 24 hours, or 864,000 blocks. */
export function oneNight(): World {
  const w = new World();
  w.move(1_000, TOKEN, ZERO, OWNER, T(1_000_000));
  w.move(1_100, TOKEN, OWNER, POOL, T(400_000));
  w.move(1_100, PLACE.usdg, user(99), POOL, U(800_000));
  w.move(1_200, TOKEN, OWNER, user(1), T(50_000));
  w.move(1_300, TOKEN, OWNER, user(2), T(10_000));
  w.move(1_350, TOKEN, OWNER, ME, T(300));
  w.move(1_360, PLACE.usdg, user(99), ME, U(5_000));
  w.swap(900_000, user(3), T(1_000), U(2_000), 2);
  // the night
  w.swap(1_300_000, user(4), T(2_000), U(4_100), 2.05);
  w.swap(1_400_000, user(5), T(5_000), U(10_500), 2.1);
  const loop = w.swap(1_450_000, user(6), T(9_000), U(19_000), 2.2);
  w.swap(1_450_000, user(6), T(-9_000), U(-18_900), 2.1, loop);
  w.move(1_500_000, TOKEN, user(1), user(7), T(50_000));
  w.move(1_600_000, TOKEN, ZERO, OWNER, T(25_000));
  w.swap(1_700_000, ME, T(100), U(212), 2.12);
  w.approve(1_710_000, PLACE.usdg, user(8), 2n ** 256n - 1n);
  w.approve(1_720_000, TOKEN, POOL, 0n);
  w.owner.set(1_800_000, user(9));
  w.eth.set(1_700_000, 5n * E18 - 10n ** 16n);
  w.nonce.set(1_700_000, 10);
  return w;
}
