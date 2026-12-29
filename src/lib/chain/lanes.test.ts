import assert from "node:assert/strict";
import http from "node:http";
import { after, test } from "node:test";
import { LIMITS } from "@/config/limits";
import { network, Reader, ReadError, visitors } from "@/lib/chain/node";
import { account, change, check, KEY, readJson, type Brief } from "@/lib/night/accounts";
import { runNight } from "@/lib/night/run";
import type { Memory } from "@/lib/night/section";
import { memoryStore } from "@/lib/server/store";
import { ME, oneNight, timeOf, TOKEN, type World } from "@t/world";

/* Visitors and nights ask the same node over HTTP here, so pauses, retries and deadlines are the real ones. Visitors are told apart by eth_chainId. */
const NAMES = ["ROBINHOOD_RPC_URL", "ROBINHOOD_ARCHIVE_URL"] as const;
const OLD = NAMES.map((n) => process.env[n]);
const servers: http.Server[] = [];
after(() => {
  servers.forEach((s) => { s.closeAllConnections(); s.close(); });
  NAMES.forEach((n, i) => { if (OLD[i] === undefined) delete process.env[n]; else process.env[n] = OLD[i]; });
});
type Seen = { at: number; visitor: boolean; busy: boolean };
async function node(w: World, busy: (visitor: boolean, seen: Seen[]) => boolean | "never"): Promise<Seen[]> {
  const seen: Seen[] = [];
  const s = http.createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c)).on("end", async () => {
      const q = JSON.parse(b) as { method: string; params: unknown[] };
      const visitor = q.method === "eth_chainId";
      const no = busy(visitor, seen);
      seen.push({ at: Date.now(), visitor, busy: no === true });
      if (no === "never") return;
      const say = (code: number, x: object) => void res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: 1, ...x }));
      if (no) return say(429, {});
      try {
        say(200, { result: visitor ? "0x1237" : await w.transport(q.method, q.params, req.url === "/archive") });
      } catch (e) {
        const kind = e instanceof ReadError ? e.kind : "refused";
        say(200, { error: kind === "reverted" ? { code: 3, message: "execution reverted" } : { code: -32000, message: kind === "toomany" ? "block range" : "refused" } });
      }
    });
  });
  await new Promise<void>((go) => s.listen(0, "127.0.0.1", go));
  servers.push(s);
  const url = `http://127.0.0.1:${(s.address() as { port: number }).port}`;
  process.env.ROBINHOOD_RPC_URL = url;
  process.env.ROBINHOOD_ARCHIVE_URL = `${url}/archive`;
  return seen;
}
async function night(w: World, deadline: number) {
  const store = memoryStore();
  const wish = check({ items: [{ kind: "token", address: TOKEN }, { kind: "wallet", address: ME }], hour: 3, zone: "UTC", cap: LIMITS.nightChoices[0], on: true });
  assert.ok(typeof wish !== "string");
  await change(store, ME, wish, timeOf(w.head) * 1000 - 5 * 86_400_000);
  const t0 = Date.now();
  const out = await runNight({ store, now: () => timeOf(w.head) * 1000, deadline }, ME, "2026-09-20");
  const a = (await account(store, ME))!;
  return { out, took: Date.now() - t0, store, a, brief: (await readJson<Brief>(store, KEY.brief(a, "2026-09-20")))! };
}
/** Strangers who ask without a break until the moment given, or until they are sent away. */
const crowd = (n: number, until: number, gone = { now: false }) => Promise.all(Array.from({ length: n }, async () => {
  while (Date.now() < until && !gone.now) await visitors("eth_chainId", [], false, until).catch(() => undefined);
}));
const whole = (b: Brief) => {
  assert.equal(b.left.length, 0);
  assert.equal(b.sections.length, 2);
  assert.deepEqual(b.sections.flatMap((s) => s.facts.filter((f) => f.state === "unread").map((f) => f.text)), []);
};

test("visitors who are refused all the time do not hold up a night", async () => {
  const w = oneNight();
  const seen = await node(w, (visitor) => visitor);
  const until = Date.now() + 9_000;
  const strangers = crowd(8, until);
  while (!seen.some((x) => x.busy)) await new Promise((r) => setTimeout(r, 20));
  const n = await night(w, 6_000);
  assert.equal(n.out, "done");
  assert.ok(n.took < 6_000, `${n.took} ms`);
  whole(n.brief);
  await strangers;
  assert.ok(Date.now() < until + 1_000, "waits and retries of visitors end with their own deadline");
});

test("when all share one limit of the node, a night still finishes in time", async () => {
  const w = oneNight();
  // The node counts by server address: 30 requests a second for everybody together.
  const seen = await node(w, (_, all) => all.filter((x) => !x.busy && x.at > Date.now() - 1_000).length >= 30);
  const until = Date.now() + 26_000;
  const gone = { now: false };
  const strangers = crowd(12, until, gone);
  await new Promise((r) => setTimeout(r, 200));
  const n = await night(w, 25_000);
  assert.equal(n.out, "done");
  whole(n.brief);
  const during = seen.filter((x) => x.at <= until - 26_000 + 200 + n.took);
  assert.ok(during.filter((x) => x.visitor).length < during.filter((x) => !x.visitor).length / 2, "visitors get the smaller part");
  gone.now = true;
  await strangers;
});

test("visitors send at a limited pace, also when nobody else is asking", async () => {
  const seen = await node(oneNight(), () => false);
  await crowd(12, Date.now() + 3_000);
  assert.ok(seen.length >= 20 && seen.length <= 36, `${seen.length} in three seconds`);
});

test("a node that never answers ends a request at the deadline, and waiting has a limit", async () => {
  await node(oneNight(), () => "never");
  let t0 = Date.now();
  // More requests than can be open at once, so some of them are still in the queue when the time is up.
  const late = await Promise.allSettled(Array.from({ length: 9 }, () => network("eth_blockNumber", [], false, t0 + 700)));
  assert.ok(late.every((x) => x.status === "rejected" && x.reason instanceof ReadError && x.reason.message === "time"));
  assert.ok(Date.now() - t0 < 1_500, `${Date.now() - t0} ms`);
  await node(oneNight(), () => true);
  t0 = Date.now();
  await assert.rejects(new Reader(5, network, t0 + 1_500).ask("eth_blockNumber", []), (e: ReadError) => e.kind === "limit" && e.message === "time");
  assert.ok(Date.now() - t0 < 2_000, `${Date.now() - t0} ms`);
});

test("a deadline that is not a whole millisecond is as good as any other", async () => {
  await node(oneNight(), () => false);
  assert.ok(await network("eth_blockNumber", [], false, Date.now() + 2_000.5).then(() => true, (e: ReadError) => e.message !== "time"));
});

test("a night that runs out of time says so on the lines, and the next one looks at those hours again", async () => {
  const w = oneNight();
  let n = 0;
  await node(w, () => (++n > 45 ? "never" : false));
  const r = await night(w, 4_000);
  assert.equal(r.out, "done");
  assert.ok(r.took < 5_500, `${r.took} ms`);
  const s = r.brief.sections.find((x) => x.late)!;
  assert.ok(s, JSON.stringify(r.brief.left));
  const open = s.facts.filter((f) => f.state === "unread");
  assert.ok(open.length > 0);
  assert.ok(open.every((f) => /ran out of time/.test(f.text)), open.map((f) => f.text).join("\n"));
  assert.equal((await readJson<Memory>(r.store, KEY.memory(r.a, s.item.id)))?.to, undefined);
});
