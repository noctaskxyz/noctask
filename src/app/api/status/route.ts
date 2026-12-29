import { LIMITS } from "@/config/limits";
import { Reader, visitors } from "@/lib/chain/node";
import { placesUsed } from "@/lib/night/accounts";
import { spent } from "@/lib/night/budget";
import { modelReady } from "@/lib/night/model";
import { vapid } from "@/lib/night/push";
import { ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";
import { nightsOn } from "@/lib/server/ticker";
import { shared } from "@/lib/shared";

export const dynamic = "force-dynamic";

/* Asked once per half minute for all visitors together. */
const look = shared(30_000, async () => {
  const store = getStore();
  const [chain, books] = await Promise.all([
    new Reader(1, visitors, Date.now() + 10_000).block("latest").then((b) => ({ block: b.number, time: b.time }), () => null),
    store ? Promise.all([spent(store), store.get("tick:last"), placesUsed(store)]).then(([s, t, a]) => ({ ...s, tick: t ? Number(t) : null, accounts: a }), () => null) : null,
  ]);
  return {
    at: Date.now(),
    chain,
    store: !store ? "not configured" : books ? "answers" : "no answer",
    model: modelReady() ? "configured" : "not configured",
    push: vapid() ? "configured" : "not configured",
    nights: nightsOn() ? "on" : "off",
    lastTick: books?.tick ?? null,
    places: books ? { used: books.accounts, of: LIMITS.accounts } : null,
    spent: books ? { day: books.day, dayCap: LIMITS.dayNano, month: books.month, monthCap: LIMITS.monthNano } : null,
  };
});
export const GET = async () => ok(await look());
