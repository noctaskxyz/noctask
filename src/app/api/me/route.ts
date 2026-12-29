import { LIMITS } from "@/config/limits";
import { allow, badBody, clientIp, readJson } from "@/lib/guard";
import { aggregateKey } from "@/lib/netkey";
import { account, change, check, erase, KEY, readJson as stored, subs, touch, type Listed, type Refused, type Wish } from "@/lib/night/accounts";
import { nextNight } from "@/lib/night/clock";
import { modelReady } from "@/lib/night/model";
import { vapid } from "@/lib/night/push";
import { ok, personal, refuse } from "@/lib/server/respond";
import { signOut } from "@/lib/server/session";
import type { Store } from "@/lib/server/store";
import { nightsOn } from "@/lib/server/ticker";

export const dynamic = "force-dynamic";

async function view(store: Store, address: string) {
  const a = await account(store, address);
  const [briefs, browsers, progress, byHand] = a ? await Promise.all([stored<Listed[]>(store, KEY.list(a)), subs(store, a), stored<{ what: string }>(store, KEY.progress(a)), store.get(KEY.byHand(a))]) : [null, [], null, null];
  if (a) await touch(store, a);
  const next = a && nightsOn() ? nextNight(Date.now(), a) : null;
  const last = briefs?.find((b) => !b.night.endsWith("-now"))?.at;
  return {
    address, briefs: briefs ?? [], browsers: browsers.length, running: progress?.what ?? null,
    account: a && { items: a.items, hour: a.hour, zone: a.zone, cap: a.cap, on: a.on, lastNight: a.lastNight ?? null },
    /** When the next page by hand is possible; null when it is now. */
    byHandAt: byHand ? Number(byHand) + LIMITS.byHandHours * 3_600_000 : null,
    /** When the next night starts, and whether more hours lie before it than one page covers. */
    next, uncovered: Boolean(next && last && next - last > LIMITS.maxHours * 3_600_000),
    server: { summaries: modelReady(), push: vapid()?.publicKey ?? null, nights: nightsOn() },
  };
}
export const GET = (request: Request) => personal(request, "me-look", async (store, address) => ok(await view(store, address)));

const WHY: Record<Refused, [number, string]> = {
  full: [409, "All places of this first stage are taken. Readings without an account still work."],
  empty: [400, "Put at least one address on the list. To leave, use \"Delete everything\"."],
  network: [429, `At most ${LIMITS.newAccounts} new accounts a day can come from one network. Try again tomorrow. Readings without an account still work.`],
  busy: [409, "This wallet is being set up in another window. Try again in a moment."],
  gone: [409, "This account was deleted while it was being saved. Load the page again."],
};
export const PUT = (request: Request) =>
  personal(request, "me-save", async (store, address) => {
    const wish = check((await readJson<Wish>(request)) ?? {});
    if (typeof wish === "string") return refuse(400, wish);
    const net = clientIp(request);
    const saved = await change(store, address, wish, Date.now(), () => allow(store, "new-account", [aggregateKey(net) ?? net], LIMITS.newAccounts, 86_400));
    if (typeof saved === "string") return refuse(...WHY[saved]);
    return ok(await view(store, address));
  });

/** Deletes the watchlist, every report, saved values and browsers of this wallet, and ends its sessions in every browser. */
export const DELETE = (request: Request) =>
  personal(request, null, async (store, address) => {
    if ((await readJson<{ confirm?: unknown }>(request))?.confirm !== "delete") return badBody();
    await erase(store, address);
    await signOut();
    return ok({ ok: true });
  });
