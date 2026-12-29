"use client";

import { useState } from "react";
import { usd } from "@/config/limits";
import type { Fact, Step } from "@/lib/night/facts";
import type { Section } from "@/lib/night/section";
import { Icon } from "@/components/site/Icon";

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const WORD = { changed: "Changed", same: "Same", unread: "Not read" } as const;

export function FactLine({ f }: { f: Fact }) {
  const [open, setOpen] = useState(false);
  return (
    <li className={`fact fact-${f.state}`} data-fact={f.id}>
      <div className="fact-top">
        <b>{f.label}</b>
        <span className="chip"><i className="sq" />{WORD[f.state]}</span>
      </div>
      <p>{f.text}</p>
      <div className="fact-foot">
        {f.sources.map((s, i) => <a key={i} href={s.href} target="_blank" rel="noreferrer">{s.label}<Icon name="out" size={11} /></a>)}
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide the method" : "How it was read"}</button>
      </div>
      {open ? <p className="fact-how">{f.how} True for block {f.block.toLocaleString("en-US")}.</p> : null}
    </li>
  );
}
export const FactList = ({ facts, empty }: { facts: Fact[]; empty: string }) => (facts.length ? <ul className="facts">{facts.map((f) => <FactLine key={f.id} f={f} />)}</ul> : <p className="quiet">{empty}</p>);

export function Summary({ s }: { s: Section }) {
  if (!s.summary.length) return s.note ? <p className="quiet" data-testid="summary-note">{s.note}</p> : null;
  return (
    <div className="summary" data-testid="summary">
      <p className="micro">Chosen and ordered by a language model. Every sentence is a line of this report, written by code.</p>
      {s.summary.map((l, i) => <p key={i}>{l.text}</p>)}
    </div>
  );
}
export const StepList = ({ steps, busy }: { steps: Step[]; busy?: boolean }) => (
  <ol className="steps-log" aria-live="polite">
    {steps.map((s, i) => <li key={i}><time>{time(s.at)}</time><span>{s.what}</span><em>{s.nano ? usd(s.nano, 6) : `${s.reads} reads`}</em></li>)}
    {busy ? <li className="working"><time>now</time><span>{steps.length ? "Reading the chain" : "Asking the server"}</span></li> : null}
  </ol>
);
export function WindowLine({ s }: { s: Section }) {
  const { from, to } = s.window;
  const day = (t: number) => new Date(t * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return <p className="micro">{day(from.time)} to {day(to.time)}, your time. Blocks {from.number.toLocaleString("en-US")} to {to.number.toLocaleString("en-US")}.</p>;
}
export function saveFile(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 1)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2_000);
}

/** One whole section: heading, summary, what changed, what did not, and the log. */
export function SectionView({ s, readAt }: { s: Section; readAt?: number }) {
  const [tab, setTab] = useState<"changed" | "same" | "log">("changed");
  const of = (x: Fact["state"][]) => s.facts.filter((f) => x.includes(f.state));
  const changed = of(["changed"]);
  const rest = of(["same", "unread"]);
  return (
    <article className="section-view" data-testid="section">
      <header>
        <div><h3>{s.item.label || (s.item.kind === "token" ? "Token" : "Wallet")}</h3><code className="mono">{s.item.address}</code>{s.ownName ? <p className="micro">The token chose this name itself. The address is what counts.</p> : null}</div>
        <button type="button" className="btn btn-dark" onClick={() => saveFile(`noctask-${s.item.kind}-${s.window.to.number}.json`, { section: s, readAt })}><Icon name="save" />Save as file</button>
      </header>
      <WindowLine s={s} />
      {s.gap ? <p className="warning">{s.gap}</p> : null}
      <Summary s={s} />
      <div className="seg" role="group" aria-label="Part of the report">
        {([["changed", `Changed ${changed.length}`], ["same", `Others ${rest.length}`], ["log", "Log and cost"]] as const).map(([id, name]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{name}</button>)}
      </div>
      {tab === "changed" ? <FactList facts={changed} empty={rest.some((f) => f.state === "unread") ? "No change was found, but some lines could not be read." : "Nothing changed in this window."} /> : tab === "same" ? <FactList facts={rest} empty="Every line changed." /> : (
        <><StepList steps={s.steps} /><p className="micro">{s.reads} chain reads. Model cost {usd(s.nano, 6)}{s.tokens ? ` for ${s.tokens.input} tokens in and ${s.tokens.output} out` : ""}.</p></>
      )}
    </article>
  );
}
