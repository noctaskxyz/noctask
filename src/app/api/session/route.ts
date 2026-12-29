import { isAddress } from "@/config/brand";
import { allowPublic, readJson, tooMany } from "@/lib/guard";
import { publicError } from "@/lib/server/public-error";
import { CLOSED, ok, refuse } from "@/lib/server/respond";
import { challenge, ownHost, sameOrigin, signIn, signOut } from "@/lib/server/session";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/** Without a signature: gives the message to sign. With one: opens the session. */
export async function POST(request: Request) {
  const store = getStore();
  if (!store) return refuse(503, CLOSED);
  const host = ownHost(request);
  if (!host || !sameOrigin(request)) return refuse(403, "This request did not come from our own page.");
  if (!(await allowPublic(store, request, "session", 12, 300))) return tooMany();
  const b = await readJson<{ address?: unknown; message?: unknown; signature?: unknown }>(request, 8_000);
  if (typeof b?.address !== "string" || !isAddress(b.address)) return refuse(400, "An address is missing.");
  try {
    if (b.signature === undefined) return ok({ message: await challenge(store, b.address, host) });
    if (typeof b.message !== "string" || typeof b.signature !== "string") return refuse(400, "The signature is missing.");
    return (await signIn(store, b.address, b.message, b.signature)) ? ok({ ok: true }) : refuse(401, "The signature does not fit. Ask for a new message and sign again.");
  } catch (e) {
    publicError("sign-in", e);
    return refuse(503, "Sign-in is not reachable right now.");
  }
}
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return refuse(403, "This request did not come from our own page.");
  await signOut().catch((e) => publicError("sign-out", e));
  return ok({ ok: true });
}
