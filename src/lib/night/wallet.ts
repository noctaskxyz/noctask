import { shortAddress } from "@/config/brand";
import { KNOWN, PLACE, topic, ZERO } from "@/config/places";
import { addressAt, addressIn, at, cleanTicker, pad, stringOf, topicOf, word } from "@/lib/chain/abi";
import { attempt, type Log, type Reader } from "@/lib/chain/node";
import { amount, count, day, src, unread, type Fact, type Source, type Window } from "@/lib/night/facts";

/*
 * What one wallet did between two blocks: its ETH, the transactions it sent, tokens in and out, and approvals it gave.
 *
 * Any contract can write an event that names any wallet. So an event alone is never told as a deed of the wallet: balances and permissions are asked
 * for as well, and the sender of the transaction is looked up. What does not hold is counted apart and stays in the saved file.
 */
export type WalletMemory = { block?: number; eth?: string; nonce?: number };
const MAX_EVENTS = 6_000;
const SHOWN = 4;
/** Tokens that are looked at closely, and transactions whose sender is looked up. */
const TOKENS = 120;
const LOOKUPS = 24;
/** From here on an amount is called unlimited. No token has a supply near it. */
const HUGE = 1n << 128n;

type Sender = "own" | "other" | "unknown";
type Approval = { kind: "amount" | "all" | "item"; token: string; spender: string; value: bigint; tx: string; block: number; /** What the contract says at the last block; null without an answer. */ left: bigint | null };

export async function walletFacts(r: Reader, wallet: string, w: Window, memory: WalletMemory): Promise<{ facts: Fact[]; memory: WalletMemory }> {
  const [a, b] = [w.from.number, w.to.number];
  const me = src.address(wallet, "wallet page");
  const facts: Fact[] = [];
  const at0 = `0x${a.toString(16)}`;
  const at1 = `0x${b.toString(16)}`;

  /* ETH and the number of sent transactions */
  const both = (tag: string, old: boolean) => attempt(async () => {
    const [e, n] = await Promise.all([r.ask<string>("eth_getBalance", [wallet, tag], old), r.ask<string>("eth_getTransactionCount", [wallet, tag], old)]);
    return { eth: BigInt(e), nonce: Number(n) };
  });
  const now = await both(at1, false);
  const saved = memory.block === a && memory.eth !== undefined ? { eth: BigInt(memory.eth), nonce: memory.nonce ?? 0 } : null;
  const was = saved ?? (await both(at0, true));
  const how = saved ? "Read at the last block and compared with the values saved the night before." : "Read at both blocks; the earlier one from a node that keeps old states.";
  if (!now || !was) {
    const text = now ? `It holds ${amount(now.eth, 18)} ETH. The balance at the start could not be read.` : "The ETH balance could not be read tonight.";
    facts.push(unread("eth", "ETH", text, b), unread("sent", "Transactions", "The number of sent transactions could not be compared.", b));
  } else {
    const d = now.eth - was.eth;
    facts.push({ id: "eth", label: "ETH", text: d === 0n ? `It holds ${amount(now.eth, 18)} ETH, the same as at the start.` : `It holds ${amount(now.eth, 18)} ETH, ${amount(d < 0n ? -d : d, 18)} ETH ${d > 0n ? "more" : "less"} than at the start.`, state: d === 0n ? "same" : "changed", ...(d ? { dir: d > 0n ? ("up" as const) : ("down" as const) } : {}), block: b, how, sources: [me, src.block(a), src.block(b)], raw: { now: String(now.eth), was: String(was.eth) } });
    const n = now.nonce - was.nonce;
    facts.push({ id: "sent", label: "Transactions", text: n > 0 ? `It sent ${count(n, "transaction")}.` : "It sent no transaction.", state: n > 0 ? "changed" : "same", block: b, how, sources: [me], raw: { now: String(now.nonce), was: String(was.nonce) } });
  }
  const sent = now && was ? now.nonce - was.nonce : null;

  /* Events. Each list is read on its own, so that a flood of one kind hides nothing of another. */
  const own = topicOf(wallet);
  const events = (topics: (string | string[] | null)[], address?: string) => attempt(() => r.logs({ topics, ...(address ? { address } : {}) }, a + 1, b, MAX_EVENTS));
  let mixed = await events([[topic("transfer"), topic("approval"), topic("approvalForAll")], own]);
  let [outLogs, permits]: (Log[] | null)[] = [null, null];
  if (mixed) [outLogs, permits] = [mixed.filter((l) => l.topics[0] === topic("transfer")), mixed.filter((l) => l.topics[0] !== topic("transfer"))];
  else {
    outLogs = await events([topic("transfer"), own]);
    permits = await events([[topic("approval"), topic("approvalForAll")], own]);
  }
  mixed = null;
  const inLogs = await events([topic("transfer"), null, own]);
  const second = await events([[topic("permit2Approval"), topic("permit2Permit"), topic("permit2Lockdown")], own], PLACE.permit2);

  const isMove = (l: Log) => l.topics.length === 3 && l.data.length >= 66 && at(l.data, 0) > 0n;
  const tokenOf = (l: Log) => l.address.toLowerCase();
  const outgoing = outLogs?.filter(isMove) ?? null;
  const incoming = inLogs?.filter(isMove) ?? null;
  const approvals = permits && lastApprovals(permits);
  const viaPermit2 = second && lastPermit2(second);

  // Names we know come first, then what may have left the wallet, then what only arrived.
  const ordered = [...new Set([...Object.keys(KNOWN), ...(viaPermit2 ?? []).map((x) => x.token), ...(approvals ?? []).map((x) => x.token), ...(outgoing ?? []).map(tokenOf), ...(incoming ?? []).map(tokenOf)])];
  const seen = new Set([...(viaPermit2 ?? []).map((x) => x.token), ...(approvals ?? []).map((x) => x.token), ...(outgoing ?? []).map(tokenOf), ...(incoming ?? []).map(tokenOf)]);
  const tokens = ordered.filter((t) => seen.has(t)).slice(0, TOKENS);
  const looked = new Set(tokens);
  const balance = (to: string) => ({ to, data: `0x70a08231${pad(wallet)}` });
  const [info, before] = await Promise.all([
    attempt(() => r.calls(tokens.flatMap((to) => [{ to, data: "0x95d89b41" }, { to, data: "0x313ce567" }, balance(to)]), b)),
    attempt(() => r.calls(tokens.map(balance), a, true)),
  ]);
  const about = new Map(tokens.map((t, i) => {
    const [s, d, e] = [0, 1, 2].map((k) => info?.[i * 3 + k] ?? null);
    const n = d && d.length >= 66 ? Number(at(d, 0)) : NaN;
    const end = e && e.length >= 66 ? at(e, 0) : null;
    const start = before === null || before[i] === null ? null : before[i] === "0x" ? 0n : before[i]!.length >= 66 ? at(before[i]!, 0) : null;
    return [t, { symbol: s ? cleanTicker(stringOf(s)) : "", decimals: n <= 36 ? n : null, moved: end === null || start === null ? null : end - start }];
  }));
  const name = (t: string) => (KNOWN[t] ? `${KNOWN[t]} (${shortAddress(t)})` : about.get(t)?.symbol ? `"${about.get(t)!.symbol}" (${shortAddress(t)})` : `a token without a name (${shortAddress(t)})`);
  const much = (t: string, v: bigint) => {
    const d = about.get(t)?.decimals;
    return d === null || d === undefined ? "an unknown amount" : amount(v, d);
  };

  /* Permissions as the contracts state them at the last block */
  if (approvals?.length) {
    const ask = approvals.map((x) => ({ to: x.token, data: x.kind === "amount" ? `0xdd62ed3e${pad(wallet)}${pad(x.spender)}` : x.kind === "all" ? `0xe985e9c5${pad(wallet)}${pad(x.spender)}` : `0x081812fc${word(x.value)}` }));
    const got = await attempt(() => r.calls(ask, b));
    approvals.forEach((x, i) => {
      const g = got?.[i];
      if (g && g.length >= 66) x.left = x.kind === "item" ? (addressAt(g, 0) === x.spender ? 1n : 0n) : at(g, 0);
    });
  }
  const open2 = viaPermit2?.filter((x) => x.value > 0n) ?? [];
  if (open2.length) {
    const got = await attempt(() => r.calls(open2.map((x) => ({ to: PLACE.permit2, data: `0x927da105${pad(wallet)}${pad(x.token)}${pad(x.spender)}` })), b));
    open2.forEach((x, i) => (x.left = got?.[i] && got[i]!.length >= 66 ? at(got[i]!, 0) : null));
  }
  /* What the transfer events add up to per token. Only both lists together can say that. */
  const net = outgoing && incoming ? new Map<string, bigint>() : null;
  if (net) for (const [l, k] of [...incoming!.map((l) => [l, 1n] as const), ...outgoing!.map((l) => [l, -1n] as const)]) net.set(tokenOf(l), (net.get(tokenOf(l)) ?? 0n) + k * at(l.data, 0));
  /* Who sent the transactions behind the events */
  const moved = (l: Log) => Boolean(about.get(tokenOf(l))?.moved);
  const lastOut = new Map((outgoing ?? []).map((l) => [tokenOf(l), l]));
  const first = <T>(list: T[], ...rank: ((x: T) => boolean)[]) => [...list].sort((x, y) => rank.reduce((s, f) => s || Number(f(y)) - Number(f(x)), 0));
  const txs = [...new Set([
    ...first(approvals ?? [], (x) => Boolean(KNOWN[x.token]), (x) => Boolean(x.left)).filter((x) => KNOWN[x.token] || x.left).map((x) => x.tx),
    ...first([...lastOut.values()], (l) => Boolean(KNOWN[tokenOf(l)]), moved).filter((l) => KNOWN[tokenOf(l)] || moved(l)).map((l) => l.transactionHash),
    ...(approvals ?? []).map((x) => x.tx),
  ])];
  const mine = new Set<string>();
  const others = new Set<string>();
  // The transaction count says how many there can be. Once all are found, every other one was sent by somebody else.
  const all = () => sent !== null && mine.size >= sent;
  for (const tx of txs.slice(0, LOOKUPS)) {
    if (all()) break;
    const from = await attempt(() => r.senderOf(tx));
    if (from) (from === wallet ? mine : others).add(tx);
  }
  const sender = (tx: string): Sender => (mine.has(tx) ? "own" : others.has(tx) || all() ? "other" : "unknown");

  facts.push(
    ...moveFacts({ list: incoming, sign: 1n }),
    ...moveFacts({ list: outgoing, sign: -1n }),
    approvalFact(),
  );
  const nfts = [...(outLogs ?? []), ...(inLogs ?? [])].filter((l) => l.topics.length === 4);
  if (nfts.length) facts.push({ id: "items", label: "Collectibles", text: `Events of ${count(nfts.length, "single item")} name this wallet as sender or receiver.${outLogs && inLogs ? "" : " Some events could not be read, so there may be more."} Anybody can send items or write such events.`, short: `Events of ${count(nfts.length, "single item")} name this wallet as sender or receiver.`, state: "changed", block: b, how: "ERC-721 transfer events of the wallet. Their contracts were not asked.", sources: nfts.slice(0, 3).map((l, i) => src.tx(l.transactionHash, `item ${i + 1}`)), raw: { count: String(nfts.length) } });
  return { facts, memory: now ? { block: b, eth: String(now.eth), nonce: now.nonce } : memory };

  function moveFacts({ list, sign }: { list: Log[] | null; sign: 1n | -1n }): Fact[] {
    const [id, label] = sign > 0n ? ["received", "Tokens in"] : ["given", "Tokens out"];
    if (!list) return [unread(id, label, `More than ${MAX_EVENTS.toLocaleString("en-US")} transfer events, or the node refused them. Tokens that ${sign > 0n ? "came in" : "went out"} are left out.`, b)];
    // What the events add up to, for tokens that name the wallet on this side.
    const sums = new Map<string, { net: bigint | null; tx: string }>();
    for (const l of list) sums.set(tokenOf(l), { net: net && (net.get(tokenOf(l)) ?? 0n), tx: l.transactionHash });
    const holds: { t: string; v: bigint; tx: string; by: Sender }[] = [];
    const doubt: { t: string; v: bigint | null }[] = [];
    let silent = 0;
    for (const [t, x] of sums) {
      const real = looked.has(t) ? (about.get(t)?.moved ?? null) : null;
      if (real !== null && real * sign > 0n) holds.push({ t, v: real * sign, tx: x.tx, by: sign > 0n ? "own" : sender(x.tx) });
      if (real === null) silent++;
      // Balance and events that differ: a false event, or a token that changes balances by itself.
      if (real === null ? (x.net ?? sign) * sign > 0n : x.net !== null && x.net !== real && x.net * sign > 0n && real * sign <= 0n) doubt.push({ t, v: x.net });
    }
    const say = (x: (typeof holds)[number]) => `${much(x.t, x.v)}${KNOWN[x.t] || about.get(x.t)?.symbol ? "" : " of"} ${name(x.t)}`;
    const line = (l: typeof holds) => `${l.slice(0, SHOWN).map(say).join("; ")}${l.length > SHOWN ? `; and ${count(l.length - SHOWN, "more token")}` : ""}`;
    const sorted = first(holds, (x) => Boolean(KNOWN[x.t]));
    const [self, foreign, open] = (["own", "other", "unknown"] as const).map((k) => sorted.filter((x) => x.by === k));
    const parts: string[] = [];
    if (sign > 0n && self.length) parts.push(`Balances that went up: ${line(self)}`, "Anybody can send tokens to a wallet, so an unknown one may be bait");
    if (sign < 0n && self.length) parts.push(`Balances that went down: ${line(self)}`);
    if (foreign.length) parts.push(`Went down in transactions that this wallet did not send: ${line(foreign)}. An earlier approval or a signature can allow that`);
    if (open.length) parts.push(`Went down, sender of the transaction not looked up: ${line(open)}`);
    if (!holds.length) parts.push(silent ? `No token balance is known to have gone ${sign > 0n ? "up" : "down"}` : `No token balance went ${sign > 0n ? "up" : "down"}`);
    if (doubt.length) parts.push(`${count(doubt.length, "more token")} ${doubt.length === 1 ? "tells" : "tell"} of a transfer that ${doubt.length === 1 ? "its" : "their"} balances do not show; anybody can write such an event`);
    const shown = [...self, ...foreign, ...open].slice(0, SHOWN);
    return [{
      id, label, text: `${parts.join(". ")}.`, ...(holds.length ? { short: `${parts[0]}.` } : {}),
      state: holds.length ? "changed" : silent ? "unread" : "same", block: b,
      how: "Tokens whose transfer events name the wallet, each with its balance at both blocks. Names in quotes were chosen by the tokens themselves.",
      sources: shown.length ? shown.map((x) => src.tx(x.tx, KNOWN[x.t] ?? shortAddress(x.t))) : [me],
      raw: { ...Object.fromEntries(sorted.slice(0, TOKENS).map((x) => [x.t, String(x.v * sign)])), ...Object.fromEntries(doubt.slice(0, TOKENS).map((x) => [`unproven ${x.t}`, String(x.v)])) },
    }];
  }

  function approvalFact(): Fact {
    const parts: string[] = [];
    const raw: Record<string, string> = {};
    const sources: Source[] = [];
    const who = (s: string) => (s === PLACE.poolManager ? "the Uniswap v4 pool manager" : s === PLACE.permit2 ? "Permit2" : shortAddress(s));
    const sum = (t: string, v: bigint) => (v >= HUGE ? "an unlimited amount" : much(t, v));
    const say = (x: Approval) => {
      if (x.kind === "item") return `${who(x.spender)} for one item of ${name(x.token)}`;
      if (x.kind === "all") return `${who(x.spender)} for a whole collection, ${name(x.token)}`;
      return `${who(x.spender)} for ${sum(x.token, x.value)} of ${name(x.token)}${rest(x)}`;
    };
    const rest = (x: { token: string; value: bigint; left: bigint | null }) => (x.left === null ? ", whether it is still open could not be read" : x.left === x.value || (x.value >= HUGE && x.left >= HUGE) ? "" : x.left === 0n ? ", used up or ended since" : `, of which ${much(x.token, x.left)} is left`);
    const line = <T,>(l: T[], f: (x: T) => string) => `${l.slice(0, SHOWN).map(f).join("; ")}${l.length > SHOWN ? `; and ${count(l.length - SHOWN, "more approval")}` : ""}`;
    const isOpen = (x: Approval) => (x.kind === "item" ? x.spender !== ZERO : x.value > 0n);
    let told = 0;
    if (approvals) {
      const open = first(approvals.filter(isOpen), (x) => Boolean(KNOWN[x.token]), (x) => Boolean(x.left));
      const self = open.filter((x) => sender(x.tx) === "own");
      // Sent by somebody else, and the contract confirms it: a signed permit, or a token that makes things up. The list of names we know tells which.
      const foreign = open.filter((x) => sender(x.tx) !== "own" && x.left);
      const known = foreign.filter((x) => KNOWN[x.token]);
      const strange = foreign.filter((x) => !KNOWN[x.token]);
      const empty = open.filter((x) => sender(x.tx) !== "own" && !x.left);
      const ended = approvals.filter((x) => !isOpen(x));
      const endedSelf = ended.filter((x) => sender(x.tx) === "own");
      if (self.length) parts.push(`It allowed ${line(self, say)}`);
      if (known.length) parts.push(`Allowed in transactions it did not send or whose sender is not known, for example by a signed permit: ${line(known, say)}`);
      if (strange.length) parts.push(`Tokens we do not know claim that it allowed, in transactions it did not send or whose sender is not known: ${line(strange, say)}`);
      if (endedSelf.length) parts.push(`It ended ${count(endedSelf.length, "approval")}`);
      const other = empty.length + ended.length - endedSelf.length;
      if (other) parts.push(`${count(other, "more approval event")} ${other === 1 ? "names" : "name"} it, but ${other === 1 ? "comes" : "come"} from transactions it did not send or could not be confirmed; anybody can write such an event`);
      told += self.length + known.length + strange.length + endedSelf.length;
      for (const x of [...self, ...known, ...strange].slice(0, SHOWN)) sources.push(src.tx(x.tx, `approval ${sources.length + 1}`));
      Object.assign(raw, { open: String(open.length), closed: String(ended.length) });
      // Every single one, so that the file is complete even where the page only counts.
      open.forEach((x, i) => (raw[`token ${i + 1}`] = [x.kind, x.token, x.spender, x.value, x.left ?? "not read", sender(x.tx), x.tx].join(" ")));
    } else parts.push("The approval events of tokens could not be read");
    if (viaPermit2) {
      const open = first(open2, (x) => Boolean(KNOWN[x.token]));
      const got = open.length ? null : viaPermit2.length;
      if (open.length) parts.push(`Through Permit2 it allowed ${line(open, (x) => `${shortAddress(x.spender)} for ${sum(x.token, x.value)} of ${name(x.token)}, until ${x.until === 0 ? "the end of that block" : x.until > 32_503_680_000 ? "no set date" : day(x.until)}${rest(x)}`)}`);
      const shut = viaPermit2.length - open.length;
      if (shut) parts.push(`It ended ${count(shut, "approval")} in Permit2`);
      told += open.length + (got ?? shut);
      for (const x of open.slice(0, 2)) sources.push(src.tx(x.tx, `Permit2 ${shortAddress(x.spender)}`));
      open.forEach((x, i) => (raw[`permit2 ${i + 1}`] = [x.token, x.spender, x.value, x.left ?? "not read", x.until, x.tx].join(" ")));
      raw.permit2 = String(open.length);
    } else parts.push("Approvals through Permit2 could not be read");
    const whole = approvals !== null && viaPermit2 !== null;
    if (whole && !told) parts.unshift("No approval by this wallet was found, neither in a token nor through Permit2");
    return {
      id: "approvals", label: "Approvals", text: `${parts.join(". ")}.`, ...(told ? { short: `${parts[0]}.` } : {}),
      state: told ? "changed" : whole ? "same" : "unread", block: b,
      how: "The last approval event per token and spender in this window, from the tokens and from Permit2, with what the token contracts and Permit2 say at the last block. Older approvals that are still open are not listed. Names in quotes were chosen by the tokens themselves.",
      sources: sources.length ? sources : [me], raw,
    };
  }
}

/** The last word per token and spender. Later events replace earlier ones. */
function lastApprovals(logs: Log[]): Approval[] {
  const last = new Map<string, Approval>();
  for (const l of logs) {
    if (l.topics.length < 3) continue;
    const kind = l.topics.length === 4 ? "item" : l.topics[0] === topic("approvalForAll") ? "all" : "amount";
    if (kind !== "item" && l.data.length < 66) continue;
    const [token, spender] = [l.address.toLowerCase(), addressIn(l.topics[2])];
    const value = kind === "item" ? BigInt(l.topics[3]) : at(l.data, 0);
    last.set(`${token}${kind}${kind === "item" ? value : spender}`, { kind, token, spender, value, tx: l.transactionHash, block: Number(l.blockNumber), left: null });
  }
  return [...last.values()];
}
/** Permit2 only writes an event for the wallet that signed or sent it, so these need no second look. */
function lastPermit2(logs: Log[]) {
  const last = new Map<string, { token: string; spender: string; value: bigint; left: bigint | null; until: number; tx: string }>();
  for (const l of logs) {
    const shut = l.topics[0] === topic("permit2Lockdown");
    const [token, spender] = shut ? [addressAt(l.data, 0), addressAt(l.data, 1)] : [addressIn(l.topics[2]), addressIn(l.topics[3])];
    const key = token + spender;
    last.delete(key);
    last.set(key, { token, spender, value: shut ? 0n : at(l.data, 0), left: null, until: shut ? 0 : Number(at(l.data, 1)), tx: l.transactionHash });
  }
  return [...last.values()];
}
