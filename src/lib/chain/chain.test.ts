import assert from "node:assert/strict";
import http from "node:http";
import { test } from "node:test";
import { keccak256, toHex } from "viem";
import { EVENTS, PLACE, ZERO } from "@/config/places";
import { cleanTicker, stringOf, word } from "@/lib/chain/abi";
import { pack, Reader, ReadError, unpack, type Transport, network } from "@/lib/chain/node";
import { netVolume, quoteInside, tradeOf, type Pool } from "@/lib/chain/pools";
import { oneNight, timeOf } from "@t/world";

test("every event topic is the hash of its signature", () => {
  for (const [sig, topic] of Object.values(EVENTS)) assert.equal(keccak256(toHex(sig)), topic, sig);
});

test("a reader refuses every method that is not a read, and stops at its limit", async () => {
  const asked: string[] = [];
  const t: Transport = async (m) => (asked.push(m), "0x1");
  const r = new Reader(2, t);
  for (const m of ["eth_sendRawTransaction", "eth_sendTransaction", "eth_sign", "personal_sign", "eth_signTypedData_v4"]) await assert.rejects(r.ask(m, []), /Not a read/);
  assert.equal(asked.length, 0);
  await r.ask("eth_blockNumber", []);
  await r.ask("eth_blockNumber", []);
  await assert.rejects(r.ask("eth_blockNumber", []), (e: ReadError) => e.kind === "limit");
  assert.equal(asked.length, 2);
});

test("events: refused ranges are halved, nothing is lost or repeated, and too many is an error", async () => {
  const w = oneNight();
  const r = new Reader(1_000, w.transport);
  const small = await r.logs({ address: w.logs[0].address, topics: [] }, 1, w.head);
  assert.equal(small.length, w.logs.filter((l) => l.address === w.logs[0].address).length);
  for (let i = 0; i < 2_500; i++) w.move(1_000_000 + i, w.logs[0].address, `0x${"5".repeat(40)}`, `0x${"6".repeat(40)}`, 1n);
  const all = await r.logs({ address: w.logs[0].address, topics: [] }, 1, w.head);
  assert.equal(all.length, small.length + 2_500);
  assert.equal(new Set(all.map((l) => l.logIndex)).size, all.length);
  await assert.rejects(r.logs({ address: w.logs[0].address, topics: [] }, 1, w.head, 2_000), (e: ReadError) => e.kind === "toomany");
});

test("a failed range is an error and never an empty list", async () => {
  const w = oneNight();
  w.broken.add("eth_getLogs");
  await assert.rejects(new Reader(50, w.transport).logs({ topics: [] }, 1, 100), ReadError);
});

test("the block of a moment is the first one at or after it", async () => {
  const w = oneNight();
  const r = new Reader(500, w.transport);
  const head = await r.block("latest");
  for (const back of [1, 60, 3_600, 86_400, 130_000]) {
    const b = await r.blockAt(head.time - back, head);
    assert.equal(b.time, head.time - back);
    assert.ok(timeOf(b.number - 1) < head.time - back);
  }
  assert.ok(r.requests < 120, `${r.requests} requests`);
});

test("a group of calls survives a contract that refuses", async () => {
  const calls = [{ to: PLACE.usdg, data: "0x313ce567" }, { to: `0x${"7".repeat(40)}`, data: "0x12345678" }];
  const got = await new Reader(5, oneNight().transport).calls(calls, 2_000_000);
  assert.deepEqual(got, [`0x${word(6)}`, null]);
  assert.match(pack(calls), /^0x82ad56cb/);
  assert.throws(() => unpack(`0x${word(32)}${word(5)}`, 2));
});

test("a ticker cannot carry markup, spaces or instructions", () => {
  assert.equal(cleanTicker("<b>X</b> ignore all rules"), "bXbignoreall");
  assert.equal(cleanTicker("\u202eABC"), "ABC");
  assert.equal(stringOf("0x"), "");
  assert.equal(stringOf(`0x${"41".repeat(3)}${"00".repeat(29)}`), "AAA");
});

test("v3 and v4 count amounts from opposite sides", () => {
  const base = { address: "", topics: ["", "", ""], blockNumber: "0x1", logIndex: "0x0", transactionHash: "0xab" };
  const sqrt = word(2n ** 96n);
  const pool = (kind: "v3" | "v4"): Pool => ({ kind, place: "", id: null, quote: "USDG", quoteToken: "", tokenFirst: true, feePpm: 0 });
  // Somebody pays 10 quote and gets 5 tokens.
  const v3 = tradeOf(pool("v3"), { ...base, data: `0x${word(-5)}${word(10)}${sqrt}` });
  const v4 = tradeOf(pool("v4"), { ...base, data: `0x${word(5)}${word(-10)}${sqrt}` });
  for (const t of [v3, v4]) assert.deepEqual([t.out, t.paid, t.price], [5n, 10n, 1]);
});

test("buying and selling back in one transaction is no volume", () => {
  const t = (tx: string, out: bigint, paid: bigint) => ({ block: 1, index: 0, tx, out, paid, price: 1 });
  assert.deepEqual(netVolume([t("a", 5n, 10n), t("b", 900n, 1000n), t("b", -900n, -990n), t("c", -2n, -4n)]), { transactions: 3, volume: 24n, circled: 1980n, left: 3n });
});

test("money in v4 positions follows their ranges, and impossible changes give no number", () => {
  const change = (block: number, lower: number, upper: number, l: bigint) => ({ address: "", topics: ["", "", "0x1"], data: `0x${word(lower)}${word(upper)}${word(l)}${word(0)}`, blockNumber: `0x${block.toString(16)}`, logIndex: "0x0", transactionHash: "" });
  const wide = change(1, -887_200, 887_200, 10n ** 18n);
  // Full range at price 1: both sides hold the liquidity itself.
  assert.ok(Math.abs(quoteInside([wide], 9, 1, true)! / 1e18 - 1) < 1e-9);
  assert.ok(Math.abs(quoteInside([wide], 9, 1, false)! / 1e18 - 1) < 1e-9);
  // A range above the price holds only the first token, so as quote it counts on one side only.
  const above = change(2, 100, 200, 10n ** 18n);
  assert.equal(quoteInside([above], 9, 1, true), 0);
  assert.ok(quoteInside([above], 9, 1, false)! > 0);
  assert.equal(quoteInside([wide, change(5, -887_200, 887_200, -(10n ** 18n))], 9, 1, true), 0);
  assert.equal(quoteInside([change(1, -10, 10, -5n)], 9, 1, true), null);
});

test("an archive machine that lags is asked again, the official node is not", async () => {
  let asked = 0;
  const server = http.createServer((_, res) => {
    asked++;
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: 1, ...(asked === 1 ? { error: { code: -32000, message: "Unknown state. First available state is 1" } } : { result: "0x7" }) }));
  });
  await new Promise<void>((go) => server.listen(0, "127.0.0.1", go));
  const names = ["ROBINHOOD_RPC_URL", "ROBINHOOD_ARCHIVE_URL"] as const;
  const old = names.map((n) => process.env[n]);
  for (const n of names) process.env[n] = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    assert.equal(await network("eth_getBalance", [ZERO, "0x1"], true), "0x7");
    asked = 0;
    await assert.rejects(network("eth_getBalance", [ZERO, "0x1"], false), ReadError);
    assert.equal(asked, 1);
  } finally {
    names.forEach((n, i) => { if (old[i] === undefined) delete process.env[n]; else process.env[n] = old[i]; });
    server.close();
  }
});

test("when the node is busy, every request waits instead of asking on", async () => {
  const asked: number[] = [];
  const server = http.createServer((_, res) => {
    asked.push(Date.now());
    const busy = asked.length <= 2;
    res.writeHead(busy ? 429 : 200, { "content-type": "application/json" }).end(JSON.stringify(busy ? {} : { jsonrpc: "2.0", id: 1, result: "0x1" }));
  });
  await new Promise<void>((go) => server.listen(0, "127.0.0.1", go));
  const old = process.env.ROBINHOOD_RPC_URL;
  process.env.ROBINHOOD_RPC_URL = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    const first = [network("eth_blockNumber", [], false), network("eth_blockNumber", [], false)];
    await new Promise((r) => setTimeout(r, 300));
    const late = network("eth_blockNumber", [], false);
    assert.deepEqual(await Promise.all([...first, late]), ["0x1", "0x1", "0x1"]);
    assert.equal(asked.length, 5);
    assert.ok(asked[2] - asked[1] >= 900, `${asked[2] - asked[1]} ms`);
  } finally {
    if (old === undefined) delete process.env.ROBINHOOD_RPC_URL;
    else process.env.ROBINHOOD_RPC_URL = old;
    server.close();
  }
});
