import { isAddress } from "@/config/brand";
import { allowNetwork, allowPublic, clientIp, readJson, tooMany } from "@/lib/guard";
import { aggregateKey } from "@/lib/netkey";
import { hasFresh, isExample, reading, stream } from "@/lib/server/desk";
import { refuse } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

/** A reading of the last 24 hours, without an account. Reads the chain only. The result stays in memory for ten minutes; nothing is stored or logged. */
export async function POST(request: Request) {
  const body = await readJson<{ kind?: unknown; address?: unknown }>(request, 500);
  const kind = body?.kind === "wallet" ? "wallet" : body?.kind === "token" ? "token" : null;
  if (!kind || typeof body?.address !== "string" || !isAddress(body.address)) return refuse(400, "Enter an address: 0x and 40 characters.");
  const address = body.address.toLowerCase();
  const store = getStore();
  // Looking at a finished reading or at the example costs nothing, so it has a wide limit of its own.
  const cheap = hasFresh(kind, address) || (kind === "token" && isExample(address));
  if (!(await allowPublic(store, request, cheap ? "look" : "read", cheap ? 40 : 3, cheap ? 600 : 20))) return tooMany();
  if (!cheap && !(await allowNetwork(store, request, "read-hour", 40, 3600))) return tooMany();
  // Without a known network (no proxy header) everybody would count as one, so only the common limit is used then.
  const job = reading(kind, address, aggregateKey(clientIp(request)));
  if (job === "yours") return refuse(429, "A reading from your network is still running. The next one can start when it is done.");
  return job === "full" ? refuse(503, "Several readings are running. Try again in half a minute.") : stream(job);
}
