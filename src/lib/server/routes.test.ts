import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { before, test } from "node:test";
import { privateKeyToAccount } from "viem/accounts";
import { LIMITS, PER_MINUTE } from "@/config/limits";
import { EXAMPLES } from "@/config/places";
import { ReadError, slot } from "@/lib/chain/node";
import { memoryStore } from "@/lib/server/store";
import { TOKEN, ME, oneNight, user } from "@t/world";

/* The API routes themselves, called as functions. Only the cookie jar of the framework is replaced. */
const jar = new Map<string, string>();
const g = globalThis as Record<string, unknown>;
g.__jar = { get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined), set: (n: string, v: string) => void jar.set(n, v), delete: (n: string) => void jar.delete(n) };
registerHooks({
  resolve: (name, context, next) => (name === "next/headers" ? { url: "data:text/javascript,export const cookies=async()=>globalThis.__jar", format: "module", shortCircuit: true } : next(name, context)),
});
const store = memoryStore();
g.__noctaskStore = store;
process.env.TRUST_PROXY_HEADERS = "1";
process.env.CLIENT_IP_HEADER = "cf-connecting-ip";

type Route = Record<string, (r: Request) => Promise<Response>>;
let me: Route, session: Route, run: Route;
let desk: typeof import("@/lib/server/desk");
before(async () => {
  [me, session, run] = (await Promise.all([import("@/app/api/me/route"), import("@/app/api/session/route"), import("@/app/api/me/run/route")])) as unknown as Route[];
  desk = await import("@/lib/server/desk");
});
const ask = (method: string, body?: unknown, ip = "203.0.113.5") => new Request("http://localhost:7840/x", { method, headers: { host: "localhost:7840", origin: "http://localhost:7840", "cf-connecting-ip": ip }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const signer = (n: number) => privateKeyToAccount(`0x${n.toString(16).padStart(64, "0")}`);
async function signIn(n: number, ip?: string) {
  const a = signer(n);
  const { message } = await (await session.POST(ask("POST", { address: a.address }, ip))).json();
  const r = await session.POST(ask("POST", { address: a.address, message, signature: await a.signMessage({ message }) }, ip));
  assert.equal(r.status, 200);
  return a.address.toLowerCase();
}
const wish = (more: object = {}) => ({ items: [{ kind: "token", address: TOKEN }], hour: 3, zone: "UTC", cap: LIMITS.nightChoices[0], on: true, ...more });

test("looking at the desk all the time holds back neither a page by hand nor deleting", async () => {
  await signIn(1);
  assert.equal((await me.PUT(ask("PUT", wish()))).status, 200);
  let last = 200;
  for (let i = 0; i < PER_MINUTE["me-look"] + 5; i++) last = (await me.GET(ask("GET"))).status;
  assert.equal(last, 429, "looking has its own limit");
  assert.equal((await run.POST(ask("POST", {}))).status, 202);
  assert.equal((await me.PUT(ask("PUT", wish({ hour: 4 })))).status, 200);
  assert.equal((await me.DELETE(ask("DELETE", { confirm: "delete" }))).status, 200);
});

test("deleting ends the session of the other browser too, and leaves no key of the wallet", async () => {
  const other = await signIn(2);
  const first = new Map(jar);
  await signIn(2);
  assert.notDeepEqual([...first], [...jar]);
  await me.PUT(ask("PUT", wish()));
  await me.DELETE(ask("DELETE", { confirm: "delete" }));
  for (const [k, v] of first) jar.set(k, v);
  assert.equal((await me.GET(ask("GET"))).status, 401);
  assert.deepEqual([...store.data].filter(([k, e]) => k.includes(other) || e.v.includes(other)).map(([k]) => k), []);
  assert.deepEqual([...store.sets].filter(([k, s]) => k.includes(other) || s.has(other)).map(([k]) => k), []);
});

test("one network can open a few accounts a day, another one is not affected, and empty lists open none", async () => {
  const ip = "198.51.100.7";
  await signIn(10, ip);
  assert.equal((await me.PUT(ask("PUT", wish({ items: [] }), ip))).status, 400);
  const got: number[] = [];
  for (let n = 10; n < 12 + LIMITS.newAccounts; n++) {
    await signIn(n, `198.51.100.${n}`);
    got.push((await me.PUT(ask("PUT", wish(), `198.51.100.${n}`))).status);
  }
  assert.deepEqual(got, [...Array(LIMITS.newAccounts).fill(200), 429, 429]);
  assert.equal((await me.PUT(ask("PUT", wish(), "192.0.2.1"))).status, 200);
});

test("the desk says when the next page comes", async () => {
  await signIn(3, "192.0.2.9");
  const v = await (await me.PUT(ask("PUT", wish(), "192.0.2.9"))).json();
  assert.ok(v.next > Date.now() && v.next <= Date.now() + 86_400_000 + 900_000);
  assert.equal(new Date(v.next).getUTCHours(), 3);
});

test("one network cannot take all readings, and the example always has its place", async () => {
  const never = () => new Promise<never>(() => {});
  assert.equal(typeof desk.reading("wallet", user(1), "a4:203.0.113.0/24", never), "object");
  assert.equal(desk.reading("wallet", user(2), "a4:203.0.113.0/24", never), "yours");
  assert.equal(typeof desk.reading("wallet", user(1), "a4:192.0.2.0/24", never), "object", "the same address is shared");
  for (let i = 2; i <= LIMITS.readings; i++) assert.equal(typeof desk.reading("wallet", user(10 + i), `a4:10.0.${i}.0/24`, never), "object");
  assert.equal(desk.reading("wallet", ME, "a4:10.9.9.0/24", never), "full");
  assert.equal(typeof desk.reading("token", EXAMPLES[0].address, "a4:10.9.9.0/24", never), "object");
});

test("the last good example stays while a new one is read or fails", async () => {
  const w = oneNight();
  const address = EXAMPLES[1].address;
  // The made-up token under the address of the second example.
  const as = (v: unknown): unknown => JSON.parse(JSON.stringify(v).replaceAll(address.slice(2), TOKEN.slice(2)));
  const chain = async (m: string, p: unknown[], old: boolean) => w.transport(m, as(p) as unknown[], old);
  const first = desk.reading("token", address, null, chain);
  assert.ok(typeof first === "object");
  while (!first.done) await new Promise((r) => setTimeout(r, 5));
  assert.ok("section" in first.events.at(-1)!, JSON.stringify(first.events.at(-1)));
  first.until = 0; // an hour later
  const second = desk.reading("token", address, null, async () => { throw new ReadError("down", "down"); });
  assert.equal(second, first);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(desk.reading("token", address, null, chain), first, "after a failure too");
  // A reading with gaps does not replace it either.
  const jobs = (globalThis as unknown as { __noctaskJobs: Map<string, { until: number; done: boolean }> }).__noctaskJobs;
  jobs.get(`token:${address}`)!.until = 0;
  desk.reading("token", address, null, async (m, p, old) => { if (old) throw new ReadError("down", "down"); return chain(m, p, old); });
  while (!jobs.get(`token:${address}`)!.done) await new Promise((r) => setTimeout(r, 5));
  assert.equal(desk.reading("token", address, null, chain), first, "after one with gaps");
});

test("slow readings of visitors leave room for nights and the example", async () => {
  const ends: (() => void)[] = [];
  const hold = () => new Promise<void>((r) => ends.push(r));
  const visitors = Array.from({ length: 6 }, () => slot("visitor", hold));
  let served = false;
  await slot("own", async () => { served = true; });
  assert.ok(served);
  assert.equal(ends.length, 2);
  while (ends.length) { ends.shift()!(); await new Promise((r) => setTimeout(r, 1)); }
  await Promise.all(visitors);
});
