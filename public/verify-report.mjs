#!/usr/bin/env node
// Works out the numbers of a saved report again, from the chain alone. Shares no code with the site.
//   node verify-report.mjs <report.json> [event node] [node with old states]
// The file is what the "Save as file" button of a report gives. Exit code 0: every number that was checked agrees.
import { readFileSync } from "node:fs";

const [file, RPC = "https://rpc.mainnet.chain.robinhood.com", OLD = "https://robinhood.drpc.org"] = process.argv.slice(2);
if (!file) throw new Error("Give the report file.");
const j = JSON.parse(readFileSync(file, "utf8"));
const sections = j.sections ?? [j.section ?? j];
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const SWAP = { v2: "0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822", v3: "0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67", v4: "0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f" };
const PERMIT2 = "0x000000000022d473030f116ddee9f6b43ac78ba3";
const PERMIT2_EVENTS = ["0xda9fa7c1b00402c17d0161b249b1ab8bbec047c5a52207b9c112deffd817036b", "0xc6a377bfc4eb120024a8ac08eef205be16b817020812c73223e81d1bdb9708ec", "0x89b1add15eff56b3dfe299ad94e01f2b52fbcb80ae1a3baea6ae8c04cb2b98a4"];
const ZERO = `0x${"0".repeat(40)}`;
const DEAD = "0x000000000000000000000000000000000000dead";
const x = (n) => `0x${n.toString(16)}`;
const words = (d) => d.slice(2).match(/.{64}/g).map((w) => BigInt(`0x${w}`));
const int = (n) => BigInt.asIntN(256, n);
const abs = (n) => (n < 0n ? -n : n);

async function rpc(url, method, params) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((r) => r.json()).catch(() => ({ error: { code: 429 } }));
    if (!r.error) return r.result;
    if (i > 12 || (r.error.code !== 429 && !/busy|too many requests|rate limit|timeout|unknown state|missing trie|header not found/i.test(r.error.message ?? ""))) throw new Error(r.error.message ?? "no answer");
    await new Promise((s) => setTimeout(s, 1500 * (i + 1)));
  }
}
const w32 = (n) => BigInt(n).toString(16).padStart(64, "0");
/** Token balances of many wallets at one block, through Multicall3. */
async function balances(token, who, block) {
  const out = [];
  for (let i = 0; i < who.length; i += 150) {
    const part = who.slice(i, i + 150);
    const items = part.map((w) => `${w32(token)}${w32(1)}${w32(96)}${w32(36)}70a08231${w32(w)}${"0".repeat(56)}`);
    const heads = items.map((t, n) => w32(part.length * 32 + (n * t.length) / 2));
    const r = words(await rpc(OLD, "eth_call", [{ to: "0xca11bde05977b3631167028862be2a173976ca11", data: `0x82ad56cb${w32(32)}${w32(part.length)}${heads.join("")}${items.join("")}` }, x(block)]));
    // Every answer has the same shape: success, offset, length, value.
    part.forEach((_, n) => {
      const at = 2 + Number(r[2 + n]) / 32;
      // Nothing at all comes back when the contract did not exist yet at this block.
      if (r[at] !== 1n || (r[at + 2] !== 32n && r[at + 2] !== 0n)) throw new Error("A balance did not come back");
      out.push(r[at + 2] ? r[at + 3] : 0n);
    });
  }
  return out;
}
async function logs(filter, from, to) {
  try {
    return await rpc(RPC, "eth_getLogs", [{ ...filter, fromBlock: x(from), toBlock: x(to) }]);
  } catch (e) {
    if (from === to || !/exceed|limit|timed out|large|range/i.test(e.message)) throw e;
    const mid = (from + to) >> 1;
    return [...(await logs(filter, from, mid)), ...(await logs(filter, mid + 1, to))];
  }
}
let bad = 0;
const check = (what, mine, theirs, near = 0) => {
  const good = near ? Math.abs(Number(mine) / Number(theirs) - 1) <= near || Number(mine) === Number(theirs) : String(mine) === String(theirs);
  if (!good) bad++;
  console.log(`${good ? "agrees " : "DIFFERS"} ${what}: ${mine}${good ? "" : ` (report: ${theirs})`}`);
};

for (const s of sections) {
  const [a, b] = [s.window.from.number, s.window.to.number];
  const fact = (id) => s.facts.find((f) => f.id === id && f.state !== "unread" && f.raw)?.raw;
  const it = s.item.address;
  console.log(`\n${s.item.kind} ${s.item.label} ${it}, blocks ${a} to ${b}`);
  const time = async (n) => Number((await rpc(RPC, "eth_getBlockByNumber", [x(n), false])).timestamp);
  check("start of the window", await time(a), s.window.from.time);
  check("end of the window", await time(b), s.window.to.time);
  if (s.item.kind === "token") {
    const all = (await logs({ address: it, topics: [TRANSFER] }, a + 1, b)).filter((l) => l.topics.length === 3).map((l) => ({ from: `0x${l.topics[1].slice(26)}`, to: `0x${l.topics[2].slice(26)}`, v: BigInt(l.data), tx: l.transactionHash })).filter((m) => m.v > 0n);
    const supply = fact("supply");
    if (supply) {
      check("created", all.filter((m) => m.from === ZERO).reduce((n, m) => n + m.v, 0n), supply.created);
      check("burned", all.filter((m) => m.to === ZERO || m.to === DEAD).reduce((n, m) => n + m.v, 0n), supply.burned);
      if (supply.before !== undefined) check("supply at the start", await rpc(OLD, "eth_call", [{ to: it, data: "0x18160ddd" }, x(a)]).then((d) => (d === "0x" ? 0n : words(d)[0])), supply.before);
      check("supply", words(await rpc(OLD, "eth_call", [{ to: it, data: "0x18160ddd" }, x(b)]))[0], supply.supply);
    }
    const large = fact("large");
    if (large) {
      const top = new Map();
      for (const m of all) if (![ZERO].includes(m.from) && ![ZERO, DEAD].includes(m.to) && m.v > (top.get(m.tx) ?? 0n)) top.set(m.tx, m.v);
      const three = [...top.values()].sort((p, q) => (q > p ? 1 : q < p ? -1 : 0)).slice(0, 3);
      three.forEach((v, i) => check(`large move ${i + 1}`, v, large[`value${i}`]));
    }
    const holders = fact("holders");
    if (holders) {
      // Asks both ends directly, for a sample, instead of working back from the end like the report does.
      const who = [...new Set(all.flatMap((m) => [m.from, m.to]))].filter((w) => w !== ZERO && w !== DEAD);
      check("addresses that moved it", who.length, holders.active);
      const [was, now] = [await balances(it, who, a), await balances(it, who, b)];
      check("wallets that joined", who.filter((_, i) => was[i] === 0n && now[i] > 0n).length, holders.joined);
      check("wallets that left", who.filter((_, i) => was[i] > 0n && now[i] === 0n).length, holders.left);
    }
    const price = fact("price");
    const trading = fact("trading");
    const inside = fact("liquidity");
    if (inside && inside.kind !== "v4") {
      // The pool's balance at both ends, asked directly; the report works the first one out from transfers.
      const held = (n) => rpc(OLD, "eth_call", [{ to: inside.quote, data: `0x70a08231${w32(inside.pool)}` }, x(n)]).then((d) => words(d)[0]);
      if (inside.was !== "null") check("money in the pool at the start", await held(a), inside.was);
      check("money in the pool at the end", await held(b), inside.now);
    }
    if (price?.was && price.kind !== "v4") {
      const first = `0x${(await rpc(OLD, "eth_call", [{ to: price.pool, data: "0x0dfe1681" }, x(b)])).slice(26)}` === it;
      for (const [end, n] of [["start", a], ["end", b]]) {
        const d = words(await rpc(OLD, "eth_call", [{ to: price.pool, data: price.kind === "v2" ? "0x0902f1ac" : "0x3850c7bd" }, x(n)]));
        const p = price.kind === "v2" ? Number(d[1]) / Number(d[0]) : (Number(d[0]) / 2 ** 96) ** 2;
        check(`price at the ${end}`, first ? p : 1 / p, end === "start" ? price.was : price.now, 1e-9);
      }
    }
    const main = price ?? (trading?.pool ? trading : null);
    if (main && trading) {
      const { pool, id, kind } = main;
      const swaps = await logs({ address: pool, topics: kind === "v4" ? [SWAP.v4, id] : [SWAP[kind]] }, a + 1, b);
      check("swap events", swaps.length, trading.swaps);
      // Which side is the token? The one whose transfers have the same amount as the swap.
      const first = kind === "v4" ? null : `0x${(await rpc(OLD, "eth_call", [{ to: pool, data: "0x0dfe1681" }, x(b)])).slice(26)}` === it;
      const side = first ?? (swaps.length === 0 || all.some((m) => m.v === abs(int(words(swaps[0].data)[0]))));
      const txs = new Map();
      for (const l of swaps) {
        const w = words(l.data);
        const q = kind === "v2" ? (side ? w[1] - w[3] : w[0] - w[2]) : int(w[side ? 1 : 0]);
        txs.set(l.transactionHash, (txs.get(l.transactionHash) ?? 0n) + q);
      }
      check("transactions that traded", txs.size, trading.transactions);
      check("traded amount", [...txs.values()].reduce((n, v) => n + abs(v), 0n), trading.volume);
      if (price && kind !== "v2" && swaps.length) {
        const p = (Number(words(swaps.at(-1).data)[2]) / 2 ** 96) ** 2;
        check("price after the last trade", side ? p : 1 / p, price.now, 1e-9);
      }
    }
  } else {
    const eth = fact("eth");
    const sent = fact("sent");
    for (const [end, n] of [["was", a], ["now", b]]) {
      if (eth) check(`ETH ${end}`, BigInt(await rpc(OLD, "eth_getBalance", [it, x(n)])), eth[end]);
      if (sent) check(`sent transactions ${end}`, Number(await rpc(OLD, "eth_getTransactionCount", [it, x(n)])), sent[end]);
    }
    for (const id of ["received", "given"]) for (const [t, v] of Object.entries(fact(id) ?? {})) {
      if (!t.startsWith("0x")) continue; // "unproven": events that the report itself does not vouch for
      const ask = (n) => rpc(OLD, "eth_call", [{ to: t, data: `0x70a08231${it.slice(2).padStart(64, "0")}` }, x(n)]).then((r) => (r === "0x" ? 0n : BigInt(r)));
      check(`balance change of ${t}`, (await ask(b)) - (await ask(a)), v);
    }
    const given = fact("approvals");
    if (given) {
      for (const [k, v] of Object.entries(given)) {
        const p = v.split(" ");
        if (k.startsWith("permit2 ")) check(`Permit2 approval of ${p[0]}`, words(await rpc(OLD, "eth_call", [{ to: PERMIT2, data: `0x927da105${w32(it)}${w32(p[0])}${w32(p[1])}` }, x(b)]))[0], p[3]);
        if (k.startsWith("token ") && p[0] === "amount" && p[4] !== "not") check(`approval of ${p[1]}`, words(await rpc(OLD, "eth_call", [{ to: p[1], data: `0xdd62ed3e${w32(it)}${w32(p[2])}` }, x(b)]))[0], p[4]);
      }
      // Counted from the events of Permit2 itself: a pair of token and spender is open when its last event gave more than nothing.
      if (given.permit2 !== undefined) {
        const last = new Map();
        // One question per event: the node takes no lists over a long range.
        const all = (await Promise.all(PERMIT2_EVENTS.map((e) => logs({ address: PERMIT2, topics: [e, `0x${w32(it)}`] }, a + 1, b)))).flat();
        all.sort((x, y) => Number(x.blockNumber) - Number(y.blockNumber) || Number(x.logIndex) - Number(y.logIndex));
        for (const l of all) {
          const shut = l.topics.length === 2;
          const w = words(l.data);
          last.set(shut ? `${w[0]} ${w[1]}` : `${BigInt(l.topics[2])} ${BigInt(l.topics[3])}`, shut ? 0n : w[0]);
        }
        check("open Permit2 approvals", [...last.values()].filter((v) => v > 0n).length, given.permit2);
      }
    }
  }
}
console.log(bad ? `\n${bad} numbers differ.` : "\nEvery checked number agrees with the chain.");
process.exit(bad ? 1 : 0);
