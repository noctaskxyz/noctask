import { account, KEY, put, readJson, type Brief, type Listed } from "@/lib/night/accounts";
import { LIMITS } from "@/config/limits";
import { ok, personal, refuse } from "@/lib/server/respond";

export const dynamic = "force-dynamic";

/** One report of the signed-in wallet. The key is built from the session, so no other wallet's report can be asked for. */
export const GET = (request: Request) =>
  personal(request, "me-page", async (store, address) => {
    const night = new URL(request.url).searchParams.get("night") ?? "";
    if (!/^\d{4}-\d{2}-\d{2}(-now)?$/.test(night)) return refuse(400, "Which night?");
    const a = await account(store, address);
    const brief = a && (await readJson<Brief>(store, KEY.brief(a, night)));
    if (!brief) return refuse(404, "There is no report for this night.");
    const list = (await readJson<Listed[]>(store, KEY.list(a))) ?? [];
    if (list.some((l) => l.night === night && !l.read)) await put(store, a, KEY.list(a), list.map((l) => (l.night === night ? { ...l, read: true } : l)), LIMITS.keepNights * 86_400);
    return ok(brief);
  });
