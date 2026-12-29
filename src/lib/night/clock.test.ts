import assert from "node:assert/strict";
import { test } from "node:test";
import { dueNight, nextNight, shouldRun, validZone } from "@/lib/night/clock";

const at = (s: string) => Date.parse(s);
/** Goes through time minute by minute and starts whatever is due, like the server does. */
function live(from: string, to: string, zone: string, hour: number, off: (t: number) => boolean = () => false) {
  const runs: { night: string; at: string }[] = [];
  let lastNight: string | undefined;
  for (let t = at(from); t < at(to); t += 60_000) {
    if (off(t)) continue;
    const night = shouldRun(t, { zone, hour, on: true, since: at(from), lastNight });
    if (night) {
      runs.push({ night, at: new Date(t).toISOString() });
      lastNight = night;
    }
  }
  return runs;
}

test("one night per local day, at the local hour", () => {
  const r = live("2026-12-01T20:00:00Z", "2026-12-05T20:00:00Z", "Asia/Jakarta", 5);
  assert.deepEqual(r.map((x) => x.night), ["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
  assert.ok(r.every((x) => x.at.endsWith("T22:00:00.000Z")));
});

test("a skipped and a repeated hour both give one night", () => {
  // New York 2027: 02:00 does not exist on 14 March; 01:00 happens twice on 7 November.
  assert.deepEqual(live("2027-03-13T12:00:00Z", "2027-03-15T12:00:00Z", "America/New_York", 2).map((x) => x.night), ["2027-03-14", "2027-03-15"]);
  const back = live("2027-11-06T12:00:00Z", "2027-11-08T12:00:00Z", "America/New_York", 1);
  assert.deepEqual(back.map((x) => x.night), ["2027-11-07", "2027-11-08"]);
  assert.equal(back[0].at, "2027-11-07T05:00:00.000Z");
  assert.deepEqual(live("2026-12-01T00:00:00Z", "2026-12-03T00:00:00Z", "Asia/Kathmandu", 0).length, 2);
});

test("a server that was off catches up once, and skips a night that is too old", () => {
  const off = (a: string, b: string) => (t: number) => t >= at(a) && t < at(b);
  const late = live("2026-12-01T12:00:00Z", "2026-12-03T00:00:00Z", "UTC", 3, off("2026-12-02T02:00:00Z", "2026-12-02T08:00:00Z"));
  assert.deepEqual(late, [{ night: "2026-12-02", at: "2026-12-02T08:00:00.000Z" }]);
  const lost = live("2026-12-01T12:00:00Z", "2026-12-03T12:00:00Z", "UTC", 3, off("2026-12-02T02:00:00Z", "2026-12-02T20:00:00Z"));
  assert.deepEqual(lost.map((x) => x.night), ["2026-12-03"]);
});

test("a new or changed account waits for its next hour, a paused one never runs", () => {
  const now = at("2026-12-02T05:00:00Z");
  const a = { zone: "UTC", hour: 3, on: true, since: 0 };
  assert.equal(shouldRun(now, a), "2026-12-02");
  assert.equal(shouldRun(now, { ...a, since: now - 60_000 }), null);
  assert.equal(shouldRun(now, { ...a, on: false }), null);
  assert.equal(shouldRun(now, { ...a, lastNight: "2026-12-02" }), null);
  // Another zone cannot bring back a day that was already done.
  assert.equal(shouldRun(now, { ...a, zone: "Pacific/Honolulu", hour: 10, lastNight: "2026-12-02" }), null);
  assert.equal(dueNight(at("2027-01-01T01:00:00Z"), "UTC", 3).night, "2026-12-31");
});

test("time zones are checked", () => {
  for (const z of ["Asia/Jakarta", "UTC", "America/Argentina/Buenos_Aires", "Etc/GMT+5"]) assert.ok(validZone(z), z);
  for (const z of ["", "Mars/Base", "UTC\n", "../etc", 5, null, "x".repeat(99)]) assert.ok(!validZone(z), String(z));
});

test("the next night is announced as it will really start", () => {
  const now = at("2026-12-02T06:30:00Z");
  const a = { zone: "UTC", hour: 7, on: true, since: 0, lastNight: "2026-12-01" };
  assert.equal(nextNight(now, a), at("2026-12-02T07:00:00Z"));
  // Moved from 7 to 6 at half past six: today's hour has passed, so it is tomorrow.
  assert.equal(nextNight(now, { ...a, hour: 6, since: now }), at("2026-12-03T06:00:00Z"));
  assert.equal(nextNight(now, { ...a, zone: "Asia/Kathmandu", hour: 5, since: now }), at("2026-12-02T23:15:00Z"));
  assert.equal(nextNight(now, { ...a, on: false }), null);
});
