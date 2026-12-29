import { explorer } from "@/config/brand";

/*
 * A fact is a line written by code from one or more reads. `raw` keeps the unrounded values, so that anybody can work the line out again.
 * "same" is a claim like any other: a fact has this state only when every read it needs succeeded and shows it. Otherwise it is "unread".
 */
export type Source = { label: string; href: string };
export type FactState = "changed" | "same" | "unread";
export type Fact = {
  id: string;
  label: string;
  text: string;
  /** The same in one sentence, for the top of the page. Written by code, like `text`. */
  short?: string;
  state: FactState;
  /** Which way the main figure went. */
  dir?: "up" | "down";
  /** The block the statement is true for. */
  block: number;
  how: string;
  sources: Source[];
  raw?: Record<string, string>;
};
export type Window = { from: { number: number; time: number }; to: { number: number; time: number } };
export type Step = { at: number; what: string; reads: number; nano: number };

export const src = {
  tx: (h: string, label = "transaction"): Source => ({ label, href: explorer.tx(h) }),
  block: (n: number): Source => ({ label: `block ${n.toLocaleString("en-US")}`, href: explorer.block(n) }),
  address: (a: string, label = "contract"): Source => ({ label, href: explorer.address(a) }),
  token: (a: string, label = "token"): Source => ({ label, href: explorer.token(a) }),
};

const grouped = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
/** A whole number of the smallest unit as text, cut (not rounded up) to about five significant digits. */
export function amount(value: bigint, decimals: number, digits = 5): string {
  const neg = value < 0n;
  const s = (neg ? -value : value).toString().padStart(decimals + 1, "0");
  const whole = s.slice(0, s.length - decimals);
  const part = decimals ? s.slice(-decimals) : "";
  const lead = whole === "0" ? part.length - part.replace(/^0+/, "").length : 0;
  const keep = whole === "0" ? lead + Math.max(1, digits - 1) : Math.max(0, digits - whole.length);
  const frac = part.slice(0, keep).replace(/0+$/, "");
  if (whole === "0" && !frac) return "0";
  return `${neg ? "-" : ""}${grouped(whole)}${frac ? `.${frac}` : ""}`;
}
/** A price or ratio with about five significant digits, never in exponent form. */
export function figure(v: number): string {
  if (!Number.isFinite(v)) return "unknown";
  if (v === 0) return "0";
  const digits = Math.min(18, Math.max(0, 4 - Math.floor(Math.log10(Math.abs(v)))));
  const [w, f] = v.toFixed(digits).split(".");
  const cut = f?.replace(/0+$/, "");
  return `${grouped(w)}${cut ? `.${cut}` : ""}`;
}
/** How far two different values are apart; null when there is nothing to divide by. It says nothing about whether they are equal. */
export function percent(now: number, was: number): string | null {
  if (!(was > 0) || !Number.isFinite(now)) return null;
  const p = Math.abs((now / was - 1) * 100);
  if (p < 0.01) return "less than 0.01%";
  return `${p >= 100 ? grouped(p.toFixed(0)) : p >= 1 ? p.toFixed(1) : p.toFixed(2)}%`;
}
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
export const day = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
export const unread = (id: string, label: string, text: string, block: number, how = "This read did not work or was too large."): Fact => ({ id, label, text, state: "unread", block, how, sources: [src.block(block)] });
