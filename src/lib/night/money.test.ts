import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { LIMITS, MODEL, NANO, WORST_SUMMARY } from "@/config/limits";
import { periods, reserve, settle, spent } from "@/lib/night/budget";
import type { Fact } from "@/lib/night/facts";
import { modelReady, request, worstCase, write } from "@/lib/night/model";
import { memoryStore } from "@/lib/server/store";
import { Provider } from "@t/provider";

const p = new Provider();
before(async () => {
  await p.start();
  process.env.NOCTASK_LOCAL_MODEL_URL = p.url;
  process.env.OPENROUTER_API_KEY = "test-only";
});
after(() => p.stop());
const NOW = Date.UTC(2026, 11, 28, 12);

test("a thousand calls at once never get past a limit", async () => {
  for (const [cap, price] of [[1_000_000, 70_001], [LIMITS.dayNano * 3, 1_600_000]] as const) {
    const s = memoryStore(() => NOW);
    // Every answer of the store arrives late and in another order, as over a network.
    const slow = { ...s, add: async (l: Parameters<typeof s.add>[0]) => { await new Promise((r) => setTimeout(r, Math.random() * 5)); const out = await s.add(l); await new Promise((r) => setTimeout(r, Math.random() * 5)); return out; } };
    const got = await Promise.all(Array.from({ length: 1_000 }, () => reserve(slow, { name: "x", cap }, price, NOW)));
    const accepted = got.filter((g) => g.ok).length * price;
    assert.ok(accepted <= Math.min(cap, LIMITS.dayNano), `${accepted}`);
    assert.ok(accepted > 0);
    assert.equal((await spent(s, NOW)).day, accepted, "refused calls leave nothing behind");
  }
});

test("night, day and month limits each stop a call, and one refusal leaves the others unchanged", async () => {
  const s = memoryStore(() => NOW);
  const k = periods(NOW);
  assert.deepEqual(await reserve(s, { name: "n", cap: 10 }, 11, NOW), { ok: false, why: "night" });
  await s.set(k.day, String(LIMITS.dayNano - 5));
  assert.deepEqual(await reserve(s, { name: "n", cap: 100 }, 6, NOW), { ok: false, why: "day" });
  await s.set(k.day, "0");
  await s.set(k.month, String(LIMITS.monthNano - 5));
  assert.deepEqual(await reserve(s, { name: "n", cap: 100 }, 6, NOW), { ok: false, why: "month" });
  assert.equal((await reserve(s, { name: "n", cap: 100 }, 5, NOW)).ok, true);
  assert.equal((await spent(s, NOW)).month, LIMITS.monthNano);
});

test("no store, a store that is down and a senseless price are all refused", async () => {
  const s = memoryStore();
  s.down = true;
  for (const [store, price] of [[null, 5], [s, 5], [memoryStore(), 0], [memoryStore(), NaN], [memoryStore(), -1]] as const) assert.deepEqual(await reserve(store, { name: "n", cap: 100 }, price), { ok: false, why: "store" });
});

test("after the call the real price counts, an unknown one counts in full, a higher one is added", async () => {
  for (const [used, total] of [[400, 400], [null, 1_000], [NaN, 1_000], [-3, 1_000], [0, 0], [5_000, 5_000]] as const) {
    const s = memoryStore(() => NOW);
    const r = await reserve(s, { name: "n", cap: 2_000 }, 1_000, NOW);
    assert.ok(r.ok);
    assert.equal(await settle(s, r.hold, used), total);
    assert.deepEqual(await spent(s, NOW), { day: total, month: total });
    assert.equal(await s.get("spend:n"), String(total));
  }
});

const fact = (id: string, text: string): Fact => ({ id, label: "Price", text, state: "changed", dir: "up", block: 1, how: "", sources: [] });
const FACTS = [fact("price", "One TEST costs 2.12 USDG, up 6.0% from 2 USDG at the start."), fact("trading", "4 transactions traded 14,912 USDG in the main pool.")];

test("a request is never larger than what was reserved for it", () => {
  const body = request(FACTS)!;
  assert.ok(worstCase(body) <= WORST_SUMMARY);
  const j = JSON.parse(body);
  assert.deepEqual([j.model, j.max_output_tokens, j.tools, j.plugins, j.user], ["openai/gpt-6-luna", MODEL.maxOutputTokens, undefined, undefined, undefined]);
  assert.deepEqual(j.provider, { only: ["openai"], allow_fallbacks: false, require_parameters: true, zdr: true, max_price: { prompt: 0.125, completion: 0.5 } });
  assert.deepEqual([j.text.format.type, j.text.format.strict, j.text.format.schema.additionalProperties, j.reasoning.effort], ["json_schema", true, false, "none"]);
  assert.equal(request([fact("a", "x".repeat(20_000))]), null);
  assert.ok(WORST_SUMMARY < LIMITS.nightChoices[0], "the smallest cap pays for one summary at least");
  assert.ok(LIMITS.monthNano === 15 * NANO);
});

test("every way the provider can fail gives no summary, and counts what it may have cost", async () => {
  const body = request(FACTS)!;
  for (const [mood, used] of [["fails", null], ["garbage", null], ["stream", null], ["busy", 0], ["bad-key", 0], ["no-credit", 0], ["no-endpoint", 0], ["bad-request", null], ["blocked", null], ["error-in-200", null], ["failed-in-200", null], ["dear", 20_000_000], ["wrong-cost", null], ["no-usage", null], ["wrong-usage", null], ["cut", 900 * 125 + 80 * 500], ["refuses", 900 * 125 + 5 * 500], ["huge-usage", 2_000_000 * 125 + 500 * 500], ["talks", 900 * 125 + 80 * 500], ["good", 900 * 125 + 80 * 500]] as const) {
    p.mood = mood;
    const a = await write(body);
    assert.equal(a.used, used, mood);
    assert.equal(a.picks !== null, ["good", "no-usage", "wrong-usage", "huge-usage", "dear", "wrong-cost"].includes(mood), mood);
  }
});

test("a provider that never answers is cut off and counted in full", async () => {
  p.mood = "slow";
  const real = AbortSignal.timeout;
  AbortSignal.timeout = () => real.call(AbortSignal, 150);
  try {
    assert.deepEqual(await write(request(FACTS)!), { picks: null, used: null, note: "no answer in time" });
  } finally {
    AbortSignal.timeout = real;
  }
});

test("the key goes to the provider or to this computer, and nowhere else", async () => {
  const real = globalThis.fetch;
  const seen: string[] = [];
  const headers: string[] = [];
  globalThis.fetch = (async (u: string, o: RequestInit) => (seen.push(String(u)), headers.push(Object.keys(o.headers!).sort().join()), new Response("{}", { status: 500 }))) as typeof fetch;
  try {
    for (const url of ["https://evil.example/v1", "http://127.0.0.1.evil.example/", "http://10.0.0.1:80/x", "http://127.0.0.1:99@evil.example/"]) {
      process.env.NOCTASK_LOCAL_MODEL_URL = url;
      await write("{}");
    }
    assert.deepEqual([...new Set(seen)], ["https://openrouter.ai/api/v1/responses"]);
    assert.deepEqual([...new Set(headers)], ["authorization,content-type"], "nothing in the headers names the site");
  } finally {
    globalThis.fetch = real;
    process.env.NOCTASK_LOCAL_MODEL_URL = p.url;
  }
});

test("a key for the provider itself is not read any more", async () => {
  const key = process.env.OPENROUTER_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  process.env.OPENAI_API_KEY = "test-only";
  const before = p.calls.length;
  try {
    assert.equal(modelReady(), false);
    assert.deepEqual(await write(request(FACTS)!), { picks: null, used: 0, note: "not configured" });
    assert.equal(p.calls.length, before);
  } finally {
    delete process.env.OPENAI_API_KEY;
    process.env.OPENROUTER_API_KEY = key;
  }
});
