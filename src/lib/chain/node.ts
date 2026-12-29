import { at, hex, pad, word } from "@/lib/chain/abi";
import { LIMITS } from "@/config/limits";
import { PLACE, SPAN_ANY_CONTRACT, SPAN_ONE_CONTRACT } from "@/config/places";
import { readCappedResponse } from "@/lib/server/capped";

/*
 * Reads from Robinhood Chain. READS is everything this client can ask for, so no code path of a report can send a transaction or sign.
 * Every request to a node is counted, and a reader stops at its limit.
 */
const OFFICIAL = "https://rpc.mainnet.chain.robinhood.com";
/** Keeps old states and answers without a key. The official node forgets a state after some minutes. */
const ARCHIVE = "https://robinhood.drpc.org";
const READS = new Set(["eth_blockNumber", "eth_chainId", "eth_call", "eth_getBlockByNumber", "eth_getLogs", "eth_getCode", "eth_getStorageAt", "eth_getBalance", "eth_getTransactionCount", "eth_getTransactionByHash"]);
const MAX_BYTES = 24_000_000;
const TIMEOUT = 20_000;
const NO_STATE = "The node does not have this state";

export type Log = { address: string; topics: string[]; data: string; blockNumber: string; transactionHash: string; logIndex: string };
export type Filter = { address?: string | string[]; topics: (string | string[] | null)[] };
export type Block = { number: number; time: number };

/** `kind`: "reverted" is the contract's own answer; "refused" the node's; "down" no answer; "limit" the reader's own cap. */
export class ReadError extends Error {
  constructor(message: string, readonly kind: "reverted" | "refused" | "down" | "limit" | "toomany") {
    super(message);
  }
}
/** `until`: the moment (ms) after which nobody waits for the answer any more. */
export type Transport = (method: string, params: unknown[], old: boolean, until?: number) => Promise<unknown>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/**
 * At most this many requests of the whole process are open at once; the public nodes answer bursts with 429. Visitors without an account may hold
 * only half of them, so that slow readings of strangers never stop a night or the example on the home page.
 */
const OPEN = { own: 4, visitor: 2 } as const;
export type Lane = keyof typeof OPEN;
const open = { own: 0, visitor: 0 };
const waiting: { lane: Lane; go: () => void }[] = [];
const room = (lane: Lane) => open.own + open.visitor < OPEN.own && open[lane] < OPEN[lane];
const late = () => new ReadError("time", "limit");
export async function slot<T>(lane: Lane, run: () => Promise<T>, until = Infinity): Promise<T> {
  if (room(lane)) open[lane]++;
  else {
    await new Promise<void>((go, stop) => {
      let timer: NodeJS.Timeout | undefined;
      const mine = { lane, go: () => { clearTimeout(timer); go(); } };
      waiting.push(mine);
      if (until < Infinity) timer = setTimeout(() => { waiting.splice(waiting.indexOf(mine), 1); stop(late()); }, Math.max(0, until - Date.now()));
    });
  }
  try {
    return await run();
  } finally {
    open[lane]--;
    // The place is taken for the next one before it wakes up, so nobody can slip in between.
    for (let i = waiting.findIndex((w) => room(w.lane)); i >= 0; i = waiting.findIndex((w) => room(w.lane))) {
      const [next] = waiting.splice(i, 1);
      open[next.lane]++;
      next.go();
    }
  }
}

const isTooMany = (m: string) => /exceeds limit|more than \d+ (results|logs)|too large|response size|query timed out|timed out|exceed.*range|block range/i.test(m);

async function ask(url: string, method: string, params: unknown[], until: number): Promise<unknown> {
  let res: Response;
  let text: string | null;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(Math.max(1, Math.ceil(Math.min(TIMEOUT, until - Date.now())))) });
    if (res.status === 429) throw new ReadError("busy", "down");
    text = await readCappedResponse(res, MAX_BYTES);
  } catch (e) {
    if (e instanceof ReadError) throw e;
    throw new ReadError("The node did not answer", "down");
  }
  if (text === null) throw new ReadError("The answer is too large", "toomany");
  let body: { result?: unknown; error?: { code?: number; message?: unknown; data?: unknown } };
  try {
    body = JSON.parse(text);
  } catch {
    throw new ReadError("The node did not answer in JSON", "down");
  }
  if (body.error) {
    const m = typeof body.error.message === "string" ? body.error.message : "";
    if (body.error.code === 3 || /^\s*execution reverted/i.test(m)) throw new ReadError("reverted", "reverted");
    if (body.error.code === 429 || /too many requests|rate limit/i.test(m)) throw new ReadError("busy", "down");
    if (method === "eth_getLogs" && isTooMany(m)) throw new ReadError("Too many events", "toomany");
    // Behind the archive's address stand several machines, and one of them can lag. For the official node the same words are final.
    if (/unknown state|missing trie|state .*not available|header not found/i.test(m)) throw new ReadError(NO_STATE, "refused");
    throw new ReadError("The node refused the question", "refused");
  }
  if (body.result === undefined) throw new ReadError("The node gave no result", "down");
  return body.result;
}

const isLocal = (url: string) => /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/.test(url);
/** Sleeps, but never past the deadline: then it ends with the reason instead. */
async function pause(ms: number, until: number) {
  await sleep(Math.max(0, Math.min(ms, until - Date.now())));
  if (Date.now() >= until) throw late();
}
/*
 * What one node was heard to say, per lane. The public nodes count by server address, and their limit is not published. So a refused visitor pauses
 * visitors only, a refused night pauses both and visitors for twice as long, and visitors never send faster than PACE. The rest is left to the nights
 * and the example.
 */
type Manners = { quiet: Record<Lane, number>; /** When the own lane last asked. */ own: number; purse: number; at: number };
const nodes = new Map<string, Manners>();
const PACE = LIMITS.visitorPace;
/** The longest one request waits for a busy node, all its tries together. */
const PATIENCE = 30_000;
const manners = (url: string) => {
  const m = nodes.get(url) ?? { quiet: { own: 0, visitor: 0 }, own: 0, purse: PACE.burst, at: Date.now() };
  nodes.set(url, m);
  return m;
};
function refused(m: Manners, lane: Lane, ms: number) {
  const now = Date.now();
  if (lane === "own") m.quiet.own = Math.max(m.quiet.own, now + ms);
  m.quiet.visitor = Math.max(m.quiet.visitor, now + (lane === "own" ? 2 * ms : ms));
}
/** Waits while the node wants to be left alone, `left` ms at most, and returns what is left of that. */
async function calm(m: Manners, lane: Lane, left: number, until: number): Promise<number> {
  for (let wait = m.quiet[lane] - Date.now(); wait > 0 && left > 0; wait = m.quiet[lane] - Date.now()) {
    const ms = Math.min(left, wait + Math.random() * 200);
    left -= ms;
    await pause(ms, until);
  }
  return left;
}
/** A visitor's request pays one coin; coins come back at the pace. */
async function pay(m: Manners, until: number) {
  for (;;) {
    const now = Date.now();
    const pace = now - m.own < 5_000 ? PACE.shared : PACE.alone;
    m.purse = Math.min(PACE.burst, m.purse + ((now - m.at) / 1_000) * pace);
    m.at = now;
    if (m.purse >= 1) return void m.purse--;
    await pause(((1 - m.purse) / pace) * 1_000 + Math.random() * 100, until);
  }
}
/** The server's own node first, when one is set, then the public one. A local node is used alone. */
const through = (lane: Lane): Transport => async (method, params, old, until = Infinity) => {
  const own = process.env.ROBINHOOD_RPC_URL;
  const archive = process.env.ROBINHOOD_ARCHIVE_URL || ARCHIVE;
  const list = old ? [archive] : own ? (isLocal(own) ? [own] : [own, OFFICIAL]) : [OFFICIAL];
  let last: unknown;
  let left = PATIENCE;
  for (const url of list) {
    const m = manners(url);
    for (let k = 0; k < 7; k++) {
      if (Date.now() >= until) throw late();
      left = await calm(m, lane, left, until);
      if (lane === "visitor") await pay(m, until);
      else m.own = Date.now();
      try {
        return await slot(lane, () => ask(url, method, params, until), until);
      } catch (e) {
        last = e;
        if (Date.now() >= until) throw late();
        if (!(e instanceof ReadError) || (e.kind !== "down" && !(old && e.message === NO_STATE))) break;
        if (e.message === "busy") refused(m, lane, 1_000 * 2 ** Math.min(k, 3));
        await pause(400 * 2 ** Math.min(k, 3) + Math.random() * 300, until);
      }
    }
    if (last instanceof ReadError && (last.kind === "reverted" || last.kind === "toomany")) throw last;
  }
  throw last;
};
export const network = through("own");
export const visitors = through("visitor");

/**
 * A question that fails must not take the rest of the work with it: it gives null, and its line becomes "not read". That also holds when the time is
 * up. Only the reader's limit of requests ends the work.
 */
export async function attempt<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof ReadError && (e.kind !== "limit" || e.message === "time")) return null;
    throw e;
  }
}

type Call = { to: string; data: string };
export class Reader {
  requests = 0;
  /** The time ran out while questions were still open. */
  late = false;
  constructor(readonly limit: number, private readonly transport: Transport = network, private readonly until = Infinity) {}

  async ask<T>(method: string, params: unknown[], old = false): Promise<T> {
    if (!READS.has(method)) throw new Error(`Not a read: ${method}`);
    if (this.requests >= this.limit) throw new ReadError("requests", "limit");
    try {
      if (Date.now() >= this.until) throw late();
      this.requests++;
      return (await this.transport(method, params, old, this.until)) as T;
    } catch (e) {
      if (e instanceof ReadError && e.kind === "limit" && e.message === "time") this.late = true;
      throw e;
    }
  }

  async block(n: number | "latest"): Promise<Block> {
    const b = await this.ask<{ number: string; timestamp: string } | null>("eth_getBlockByNumber", [n === "latest" ? n : hex(n), false]);
    if (!b) throw new ReadError("No such block", "refused");
    return { number: Number(b.number), time: Number(b.timestamp) };
  }
  /** The first block at or after a moment. Guesses from the pace of the chain, so it needs few questions. */
  async blockAt(time: number, head: Block): Promise<Block> {
    if (time >= head.time) return head;
    let hi = head;
    let lo: Block = { number: 0, time: 0 };
    let pace = 0.14;
    for (let i = 0; i < 40 && hi.number - lo.number > 1; i++) {
      // Leans a little towards the past at first, so that the true block is soon between two known ones.
      const guess = i < 12 ? hi.number - Math.ceil((hi.time - time) / pace) - (lo.number ? 0 : 50) : Math.floor((lo.number + hi.number) / 2);
      const b = await this.block(Math.min(hi.number - 1, Math.max(lo.number + 1, guess)));
      if (hi.number > b.number && hi.time > b.time) pace = (hi.time - b.time) / (hi.number - b.number);
      if (b.time >= time) hi = b;
      else lo = b;
    }
    return hi;
  }

  /** Events in chain order. Ranges the node refuses are halved. More than `max` events is an error, so a part is never taken for the whole. */
  async logs(filter: Filter, from: number, to: number, max = 20_000): Promise<Log[]> {
    const span = filter.address ? SPAN_ONE_CONTRACT : SPAN_ANY_CONTRACT;
    const todo: [number, number][] = [];
    for (let a = from; a <= to; a += span) todo.push([a, Math.min(to, a + span - 1)]);
    const out: Log[] = [];
    let failed: unknown = null;
    const work = async () => {
      for (let r = todo.shift(); r && !failed; r = todo.shift()) {
        const [a, b] = r;
        try {
          const got = await this.ask<Log[]>("eth_getLogs", [{ ...filter, fromBlock: hex(a), toBlock: hex(b) }]);
          if (!Array.isArray(got)) throw new ReadError("The node gave no list", "down");
          out.push(...got);
          if (out.length > max) throw new ReadError("More events than one report reads", "toomany");
        } catch (e) {
          if (e instanceof ReadError && e.kind === "toomany" && b > a && out.length <= max) {
            const mid = Math.floor((a + b) / 2);
            todo.unshift([a, mid], [mid + 1, b]);
          } else failed = e;
        }
      }
    };
    await Promise.all([work(), work(), work()]);
    if (failed) throw failed;
    return out.sort((x, y) => Number(x.blockNumber) - Number(y.blockNumber) || Number(x.logIndex) - Number(y.logIndex));
  }

  /** Who sent a transaction. Events can be written by anybody; the sender of a transaction cannot. */
  async senderOf(tx: string): Promise<string> {
    const t = await this.ask<{ from?: unknown } | null>("eth_getTransactionByHash", [tx]);
    if (typeof t?.from !== "string") throw new ReadError("No such transaction", "refused");
    return t.from.toLowerCase();
  }

  /** One answer per call, null where the contract refused. Many calls travel in one request through Multicall3. */
  async calls(list: Call[], block: number, old = false): Promise<(string | null)[]> {
    const out: (string | null)[] = [];
    for (let i = 0; i < list.length; i += 250) out.push(...(await this.group(list.slice(i, i + 250), block, old)));
    return out;
  }
  private async group(list: Call[], block: number, old: boolean): Promise<(string | null)[]> {
    if (!list.length) return [];
    try {
      return unpack(await this.ask<string>("eth_call", [{ to: PLACE.multicall, data: pack(list) }, hex(block)], old), list.length);
    } catch (e) {
      // One contract can waste the gas of all others. Then the group is split until it stands alone.
      if (!(e instanceof ReadError) || !["reverted", "refused"].includes(e.kind) || list.length === 1) {
        if (e instanceof ReadError && e.kind === "reverted") return list.map(() => null);
        throw e;
      }
      const mid = list.length >> 1;
      return [...(await this.group(list.slice(0, mid), block, old)), ...(await this.group(list.slice(mid), block, old))];
    }
  }
}

/** aggregate3((address,bool,bytes)[]) with every call allowed to fail. */
export function pack(list: Call[]): string {
  const items = list.map((c) => {
    const d = c.data.slice(2);
    return pad(c.to) + word(1) + word(96) + word(d.length / 2) + d.padEnd(Math.ceil(d.length / 64) * 64, "0");
  });
  let offset = list.length * 32;
  const heads = items.map((t) => {
    const h = word(offset);
    offset += t.length / 2;
    return h;
  });
  return `0x82ad56cb${word(32)}${word(list.length)}${heads.join("")}${items.join("")}`;
}
export function unpack(data: string, n: number): (string | null)[] {
  if (Number(at(data, 1)) !== n) throw new ReadError("The group answer has the wrong length", "refused");
  return Array.from({ length: n }, (_, i) => {
    const start = 2 + Number(at(data, 2 + i)) / 32;
    const size = Number(at(data, start + 2));
    const from = 2 + (start + 3) * 64;
    return at(data, start) === 1n ? `0x${data.slice(from, from + size * 2)}` : null;
  });
}
