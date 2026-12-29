import "server-only";
import { NextResponse } from "next/server";
import { publicError } from "@/lib/server/public-error";
import { sameOrigin, whoami } from "@/lib/server/session";
import { getStore, type Store } from "@/lib/server/store";
import { PER_MINUTE } from "@/config/limits";
import { allow } from "@/lib/guard";
import { Gone } from "@/lib/night/accounts";
import { walletKey } from "@/lib/netkey";

const headers = { "cache-control": "no-store" };
export const ok = (value: unknown, status = 200) => NextResponse.json(value, { status, headers });
export const refuse = (status: number, error: string) => NextResponse.json({ error }, { status, headers });
export const CLOSED = "Accounts are not configured on this server yet. Readings without an account still work.";

/**
 * For everything that belongs to a signed-in wallet: a store, a session, our own page for changes, and a limit per wallet and kind of request.
 * `null` is for deleting: it ends the session it came with, so it needs no limit, and no other request may hold it back.
 */
export async function personal(request: Request, kind: keyof typeof PER_MINUTE | null, run: (store: Store, address: string) => Promise<Response>): Promise<Response> {
  const store = getStore();
  if (!store) return refuse(503, CLOSED);
  try {
    if (request.method !== "GET" && !sameOrigin(request)) return refuse(403, "This request did not come from our own page.");
    const address = await whoami();
    if (!address) return refuse(401, "Sign in first.");
    if (kind && !(await allow(store, kind, [walletKey(address)], PER_MINUTE[kind], 60))) return refuse(429, "Too many requests. Slow down a little.");
    return await run(store, address);
  } catch (e) {
    if (e instanceof Gone) return refuse(409, "This account was just deleted.");
    publicError("account", e);
    return refuse(503, "The account could not be reached right now. Nothing was changed for sure; load the page again to see.");
  }
}
