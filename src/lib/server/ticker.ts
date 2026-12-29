import "server-only";
import { randomUUID } from "node:crypto";
import { tick } from "@/lib/night/run";
import { getStore } from "@/lib/server/store";
import { publicError } from "@/lib/server/public-error";

/* The night clock. It runs inside the web server, once a minute. Missing a minute, an hour or a restart does no harm: see clock.ts and run.ts. */
const g = globalThis as typeof globalThis & { __noctaskTicker?: NodeJS.Timeout };
export const nightsOn = () => process.env.NOCTASK_NIGHTS !== "off" && getStore() !== null;

export function startTicker() {
  if (g.__noctaskTicker || !nightsOn()) return;
  const store = getStore()!;
  const me = randomUUID();
  let busy = false;
  const beat = async () => {
    if (busy) return;
    busy = true;
    try {
      // With several servers only one looks through the accounts per minute.
      if (await store.setNx("tick:lease", me, 50)) await tick({ store });
    } catch (e) {
      publicError("night clock", e);
    } finally {
      busy = false;
    }
  };
  g.__noctaskTicker = setInterval(() => void beat(), 60_000);
  g.__noctaskTicker.unref();
  setTimeout(() => void beat(), 5_000).unref();
}
