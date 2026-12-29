import { KNOWN } from "@/config/places";
import { ReadError, type Block, type Reader } from "@/lib/chain/node";
import { LIMITS, usd } from "@/config/limits";
import type { Fact, Step, Window } from "@/lib/night/facts";
import { compose, type Line } from "@/lib/night/picks";
import { modelReady, request, worstCase, write, type Answer } from "@/lib/night/model";
import { reserve, settle, type Purse } from "@/lib/night/budget";
import { meta, tokenFacts, type TokenMemory } from "@/lib/night/token";
import { walletFacts, type WalletMemory } from "@/lib/night/wallet";
import type { Store } from "@/lib/server/store";

/* One task from start to end: find the window, read the chain, then let the model choose the lines for the top if there is money for it. */
export type Item = { id: string; kind: "token" | "wallet"; address: string; label: string };
export type Memory = { /** Last block of the night before. */ to?: Block; token?: TokenMemory; wallet?: WalletMemory };
export type Section = {
  item: Item;
  window: Window;
  /** The name in the heading came from the token itself, not from the user or from our own list. */
  ownName?: boolean;
  facts: Fact[];
  /** Lines for the top of the page: chosen by the model, written by code. */
  summary: Line[];
  /** Why there is no summary. */
  note: string;
  /** Choices of the model that did not fit this report. */
  dropped: number;
  nano: number;
  tokens?: { input: number; output: number };
  reads: number;
  steps: Step[];
  gap?: string;
  /** The time ran out during this reading. */
  late?: boolean;
};
export type Write = (body: string) => Promise<Answer>;
export type Pay = { store: Store | null; purse: Purse; /** False when the account is gone; then nothing is ordered. */ alive?: () => Promise<boolean>; /** Claims the one paid call of this task; false when it was already made. */ claim: () => Promise<boolean>; write?: Write };

export class NotReadable extends Error {}

export async function readSection(r: Reader, item: Item, memory: Memory, head: Block, hours: number, say: (s: Step) => void = () => {}): Promise<{ section: Section; memory: Memory }> {
  const steps: Step[] = [];
  const step = (what: string, nano = 0) => {
    const s = { at: Date.now(), what, reads: r.requests, nano };
    steps.push(s);
    say(s);
  };
  const last = memory.to;
  const earliest = head.time - LIMITS.maxHours * 3600;
  let gap: string | undefined;
  let from: Block;
  if (last && last.number < head.number && last.time >= earliest) from = last;
  else {
    from = await r.blockAt(last ? earliest : head.time - hours * 3600, head);
    if (last) gap = `More than ${LIMITS.maxHours} hours passed since the last report. The time before that is not covered.`;
  }
  const w: Window = { from, to: head };
  step(`Window set: block ${from.number.toLocaleString("en-US")} to ${head.number.toLocaleString("en-US")}, ${((head.time - from.time) / 3600).toFixed(1)} hours`);
  let facts: Fact[];
  const next: Memory = { ...memory, to: head };
  let label = item.label;
  let ownName = false;
  if (item.kind === "token") {
    const m = await meta(r, item.address, head.number);
    if (!m) throw new NotReadable("There is no token at this address.");
    const known = KNOWN[item.address];
    ownName = !known && !label && Boolean(m.symbol);
    label = known ?? (label || m.symbol);
    step(known ? `Read the token: ${known}` : m.symbol ? `Read the token. It calls itself "${m.symbol}"` : "Read the token. It has no readable name");
    const got = await tokenFacts(r, item.address, m, w, memory.token ?? {});
    facts = got.facts;
    next.token = got.memory;
  } else {
    const got = await walletFacts(r, item.address, w, memory.wallet ?? {});
    facts = got.facts;
    next.wallet = got.memory;
  }
  if (r.late) {
    facts = facts.map((f) => (f.state === "unread" ? { ...f, text: `${f.text} This reading ran out of time.` } : f));
    step("The time for this task ran out. Questions still open are marked as not read");
  }
  const changed = facts.filter((f) => f.state === "changed").length;
  step(`Wrote ${facts.length} lines from the chain: ${changed} changed, ${facts.filter((f) => f.state === "unread").length} could not be read`);
  return { section: { item: { ...item, label }, ...(ownName ? { ownName } : {}), window: w, facts, summary: [], note: "", dropped: 0, nano: 0, reads: r.requests, steps, ...(gap ? { gap } : {}), ...(r.late ? { late: true } : {}) }, memory: r.late ? memory : next }; // What was missed is looked at again.
}

const REFUSED = { night: "Your spending cap for this night was reached, so the summary was left out.", day: "The daily limit of the whole service was reached, so the summary was left out.", month: "The monthly limit of the whole service was reached, so the summary was left out.", store: "The spending counter could not be reached. Without it nothing is paid for, so the summary was left out." };

/** Adds a summary. Every way this can fail leaves the facts as they are. */
export async function summarise(section: Section, pay: Pay | null, say: (s: Step) => void = () => {}): Promise<Section> {
  const s: Section = { ...section, steps: [...section.steps] };
  const step = (what: string, nano = 0) => {
    const x = { at: Date.now(), what, reads: s.reads, nano };
    s.steps.push(x);
    say(x);
  };
  const stop = (note: string) => {
    step(note);
    return { ...s, note };
  };
  if (!s.facts.some((f) => f.state === "changed")) return stop(s.facts.some((f) => f.state === "unread") ? "No change was found, and some lines could not be read. No summary was ordered." : "Nothing changed, so no summary was ordered.");
  if (!pay?.store) return stop("No summary: the model is not configured on this server.");
  if (!pay.write && !modelReady()) return stop("No summary: the model is not configured on this server.");
  const body = request(s.facts);
  if (!body) return stop("The facts are too long for one summary, so it was left out.");
  const worst = worstCase(body);
  if (pay.alive && !(await pay.alive())) return stop("The account was deleted.");
  const held = await reserve(pay.store, pay.purse, worst);
  if (!held.ok) return stop(REFUSED[held.why]);
  let mine: boolean | null = null;
  try {
    mine = await pay.claim();
  } catch {
    // Unknown is treated like taken: a second paid call is worse than a missing summary.
  }
  if (!mine) {
    await settle(pay.store, held.hold, 0);
    return stop(mine === null ? "The store did not answer when the summary was to be ordered, so it was left out. The model was not asked." : "This task was interrupted after its summary had been ordered. It is not ordered twice. What it cost is in the total of the page.");
  }
  step(`Set aside ${usd(worst, 6)}, the most this summary can cost`);
  const answer = await (pay.write ?? write)(body).catch((): Answer => ({ picks: null, used: null, note: "failed" }));
  s.nano = await settle(pay.store, held.hold, answer.used);
  if (answer.tokens) s.tokens = answer.tokens;
  if (!answer.picks) {
    step(`No summary came back (${answer.note}). Counted: ${usd(s.nano, 6)}${answer.used === null ? ", the full amount, because the real price is unknown" : ""}`, s.nano);
    return { ...s, note: "The model gave no usable summary. The lines below come straight from the chain." };
  }
  const { lines, ignored } = compose(answer.picks, s.facts);
  step(`The model chose ${lines.length} ${lines.length === 1 ? "line" : "lines"} for the top, for ${usd(s.nano, 6)}${ignored ? `; ${ignored} more did not fit this report and ${ignored === 1 ? "was" : "were"} ignored` : ""}`, s.nano);
  return { ...s, summary: lines, dropped: ignored, note: lines.length ? "" : "The model named no line of this report, so there is no summary." };
}
export const isLimit = (e: unknown) => e instanceof ReadError && e.kind === "limit";
