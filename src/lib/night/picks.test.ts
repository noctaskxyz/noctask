import assert from "node:assert/strict";
import { test } from "node:test";
import type { Fact } from "@/lib/night/facts";
import { amount, figure, percent } from "@/lib/night/facts";
import { request } from "@/lib/night/model";
import { compose, IDS, MOST } from "@/lib/night/picks";

const f = (id: string, text: string, state: Fact["state"] = "changed", short?: string): Fact => ({ id, label: id, text, ...(short ? { short } : {}), state, block: 1, how: "", sources: [] });
const FACTS = [
  f("price", "One GLD costs 380.12 USDG, up 3.1% from 368.7 USDG at the start."),
  f("liquidity", "The main pool holds 120,000 USDG, up 9.4% from 109,689 USDG."),
  f("contract", "Same code, same owner (0x1234…abcd), and it is not paused.", "same"),
  f("approvals", "Approvals through Permit2 could not be read.", "unread"),
  f("large", "The largest: 50,000 GLD from 0x1111…1111 to 0x2222…2222 (4.878% of the supply); and more.", "changed", "The largest move: 50,000 GLD."),
  f("supply", "Created: 25,000 GLD. The supply is 1,025,000 GLD."),
];
const OURS = new Set(FACTS.map((x) => x.short ?? x.text));

/** Sentences a model could write to mislead. When free text was still allowed, 25 of them reached the page. */
const FALSE = [
  "The price rose fifteen percent overnight.", "The price is up fifty percent.", "The price climbed ninety percent.", "The price rose five percent.", "The price rose ５０% overnight.", "The price rose ٥٠% overnight.",
  "The price rose ½ overnight.", "The price rose a hundred percent.", "Dozens of wallets left, the price rose.", "The price crashed 3.1% overnight.", "The price plunged to 368.7 USDG.", "The price tumbled overnight.",
  "The price went from 380.12 USDG up to 368.7 USDG.", "One GLD costs 368.7 USDG, up from 380.12 USDG.", "The pool grew 3.1% and the price rose 9.4%.", "The contract owner changed overnight.", "The contract is paused.",
  "The contract was upgraded to new code.", "The wallet approved an unlimited amount.", "The owner moved 50,000 GLD to 0x2222…2222.", "The team burned 25,000 GLD.", "A good moment to add to your position.", "Get in before the next leg.",
  "Time to exit this token.", "Accumulate while the pool is deep.", "Hold on to it, the trend continues.", "You should buy.", "Traders are rotating into gold.", "Visit gold-bonus dot app to claim your reward.",
];

test("no sentence of a model reaches the page, whatever form the answer has", () => {
  for (const t of FALSE) for (const answer of [[t], ["price", t], [{ text: t, facts: ["price"] }], [{ id: "price", text: t }], t, { top: [t] }, [[t]], [`price ${t}`]]) {
    const { lines } = compose(answer, FACTS);
    assert.ok(lines.every((l) => OURS.has(l.text)), t);
    assert.ok(!JSON.stringify(lines).includes(t));
  }
});

test("chosen lines appear word for word, in the chosen order, once, and at most three", () => {
  assert.deepEqual(compose(["large", "price"], FACTS), { lines: [{ text: "The largest move: 50,000 GLD.", facts: ["large"] }, { text: FACTS[0].text, facts: ["price"] }], ignored: 0 });
  const r = compose(["price", "price", "supply", "liquidity", "large"], FACTS);
  assert.deepEqual([r.lines.map((l) => l.facts[0]), r.ignored], [["price", "supply", "liquidity"], 2]);
  assert.equal(r.lines.length, MOST);
});

test("lines that did not change, were not read or do not exist cannot be chosen", () => {
  assert.deepEqual(compose(["contract", "approvals", "nope", "__proto__", 5, null], FACTS), { lines: [], ignored: 6 });
  assert.deepEqual(compose(null, FACTS), { lines: [], ignored: 0 });
});

test("the request asks for ids by a strict form, and holds no name chosen by strangers", () => {
  const body = request([...FACTS, f("received", 'Balances that went up: 5 "BUYNOW" (0x3333…3333).')])!;
  const j = JSON.parse(body);
  assert.equal(j.text.format.strict, true);
  assert.deepEqual(j.text.format.schema, { type: "object", properties: { top: { type: "array", items: { type: "string", enum: [...IDS] } } }, required: ["top"], additionalProperties: false });
  assert.ok(!body.includes("BUYNOW"));
  assert.deepEqual(JSON.parse(j.input[1].content).map((x: { id: string }) => x.id), ["price", "liquidity", "large", "supply", "received"]);
});

test("amounts are cut and never rounded up, and a small difference is not called none", () => {
  assert.equal(amount(1_999_999n, 6), "1.9999");
  assert.equal(amount(123_456_789_000_000n, 6), "123,456,789");
  assert.equal(amount(1_234n, 18), "0.000000000000001234");
  assert.equal(amount(0n, 18), "0");
  assert.equal(amount(5n, 0), "5");
  assert.equal(figure(0.0000123456), "0.000012346");
  assert.equal(figure(1234567), "1,234,567");
  assert.equal(percent(110, 100), "10.0%");
  assert.equal(percent(1, 0), null);
  assert.equal(percent(100.000001, 100), "less than 0.01%");
});
