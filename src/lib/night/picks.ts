import type { Fact } from "@/lib/night/facts";

/*
 * The top of a page. The model answers with the ids of lines that code has already written, in the order it finds useful, and with nothing else. Every
 * sentence shown here is one of those lines, word for word. There is no path from text of the model to the page.
 */
export type Line = { text: string; facts: string[] };
/** Every id a line can have. The model may only answer with these; anything else is refused by the provider and again here. */
export const IDS = ["price", "trading", "liquidity", "supply", "large", "holders", "contract", "eth", "sent", "received", "given", "approvals", "items"] as const;
export const MOST = 3;

/** Turns an answer into sentences. Only lines that changed can stand at the top; whatever else was named is counted and left out. */
export function compose(answer: unknown, facts: Fact[]): { lines: Line[]; ignored: number } {
  const list = Array.isArray(answer) ? answer.slice(0, 20) : [];
  const lines: Line[] = [];
  let ignored = 0;
  for (const id of list) {
    const f = facts.find((x) => x.id === id && x.state === "changed");
    if (!f || lines.length >= MOST || lines.some((l) => l.facts[0] === f.id)) ignored++;
    else lines.push({ text: f.short ?? f.text, facts: [f.id] });
  }
  return { lines, ignored };
}
