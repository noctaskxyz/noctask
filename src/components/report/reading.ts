"use client";

import { useSyncExternalStore } from "react";
import type { Step } from "@/lib/night/facts";
import type { Section } from "@/lib/night/section";

/* Readings of this page, shared by everything on it that shows the same address. Nothing is stored in the browser. */
export type Reading = { busy: boolean; steps: Step[]; section: Section | null; readAt: number; error: string | null };
const NONE: Reading = { busy: false, steps: [], section: null, readAt: 0, error: null };
const all = new Map<string, Reading>();
const heard = new Set<() => void>();
const put = (key: string, r: Reading) => {
  all.set(key, r);
  heard.forEach((f) => f());
};
const listen = (f: () => void) => (heard.add(f), () => void heard.delete(f));
export const keyOf = (kind: "token" | "wallet", address: string) => `${kind}:${address.toLowerCase()}`;
export const useReading = (key: string | null) => useSyncExternalStore(listen, () => (key && all.get(key)) || NONE, () => NONE);

export async function start(kind: "token" | "wallet", address: string, again = false) {
  const key = keyOf(kind, address);
  const had = all.get(key);
  if (had?.busy || (had?.section && !again)) return;
  let r: Reading = { ...NONE, busy: true };
  const set = (x: Partial<Reading>) => put(key, (r = { ...r, ...x }));
  set({});
  try {
    const res = await fetch("/api/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, address }) });
    if (!res.ok || !res.body) {
      const said = (await res.json().catch(() => null)) as { error?: string } | null;
      return set({ busy: false, error: said?.error ?? "The server did not answer. Try again in a minute." });
    }
    const lines = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
      const { done, value } = await lines.read();
      rest += value ?? "";
      const parts = rest.split("\n");
      rest = parts.pop() ?? "";
      for (const p of parts) {
        const e = JSON.parse(p) as { step?: Step; section?: Section; readAt?: number; error?: string };
        if (e.step) set({ steps: [...r.steps, e.step] });
        if (e.section) set({ section: e.section, readAt: e.readAt ?? Date.now() });
        if (e.error) set({ error: e.error });
      }
      if (done) break;
    }
    set({ busy: false, ...(r.section || r.error ? {} : { error: "The reading ended without a report. Try again." }) });
  } catch {
    set({ busy: false, error: r.section ? null : "The connection was lost. Try again." });
  }
}
