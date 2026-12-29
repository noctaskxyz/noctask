import { badBody, readJson } from "@/lib/guard";
import { account, KEY, put, subs } from "@/lib/night/accounts";
import { validSub, vapid } from "@/lib/night/push";
import { ok, personal, refuse } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
const MAX = 3;

export const POST = (request: Request) =>
  personal(request, "me-push", async (store, address) => {
    if (!vapid()) return refuse(503, "Browser notifications are not configured on this server.");
    const a = await account(store, address);
    if (!a) return refuse(400, "Save your watchlist first.");
    const sub = validSub(await readJson(request));
    if (!sub) return refuse(400, "This browser's push service is not on our list.");
    const rest = (await subs(store, a)).filter((s) => s.endpoint !== sub.endpoint);
    await put(store, a, KEY.subs(a), [...rest, sub].slice(-MAX));
    return ok({ browsers: Math.min(rest.length + 1, MAX) });
  });

/** Forgets one browser, or all when none is named. */
export const DELETE = (request: Request) =>
  personal(request, "me-push", async (store, address) => {
    const b = await readJson<{ endpoint?: unknown }>(request);
    if (!b) return badBody();
    const a = await account(store, address);
    if (!a) return ok({ browsers: 0 });
    const rest = typeof b.endpoint === "string" ? (await subs(store, a)).filter((s) => s.endpoint !== b.endpoint) : [];
    await put(store, a, KEY.subs(a), rest);
    return ok({ browsers: rest.length });
  });
