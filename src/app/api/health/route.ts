import { ok } from "@/lib/server/respond";
export const dynamic = "force-dynamic";
/** The web server is up. What it can reach is on /api/status. */
export const GET = () => ok({ ok: true });
