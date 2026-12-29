import { LIMITS } from "@/config/limits";
import { account, KEY, owned, put } from "@/lib/night/accounts";
import { runNight } from "@/lib/night/run";
import { publicError } from "@/lib/server/public-error";
import { ok, personal, refuse } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** One report by hand in 24 hours, whatever the time zone says. It starts here and goes on after the answer; /api/me shows how far it is. */
export const POST = (request: Request) =>
  personal(request, "me-run", async (store, address) => {
    const a = await account(store, address);
    if (!a?.items.length) return refuse(400, "Put something on the watchlist first.");
    if (await store.get(KEY.byHand(a))) return refuse(429, `You had a page by hand in the last ${LIMITS.byHandHours} hours.`);
    // Two extra tries for a run that ended without a report; more would only load the chain's public node.
    if ((await owned(store, a, KEY.tries(a), () => store.incrByEx(KEY.tries(a), 1, LIMITS.byHandHours * 3600))) > 3) return refuse(429, "Three tries did not work. Wait a day, or for the page of the night.");
    // At least 24 hours lie between two of them, so the UTC date is a name that can only be used once.
    const night = `${new Date().toISOString().slice(0, 10)}-now`;
    await put(store, a, KEY.progress(a), { what: "Starting" }, 60);
    void runNight({ store }, address, night, true).catch((e) => publicError("extra report", e));
    return ok({ started: true }, 202);
  });
