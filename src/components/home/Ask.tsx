"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { isAddress } from "@/config/brand";
import { EXAMPLES } from "@/config/places";
import type { Tone } from "@/config/checks";
import { SectionView, StepList } from "@/components/report/Lines";
import { keyOf, start, useReading } from "@/components/report/reading";
import { Icon, type IconName } from "@/components/site/Icon";

type Mode = "token" | "wallet";
const TABS: { id: string; name: string; kind: Mode; address: string; icon: IconName; tone: Tone }[] = [
  { id: "sgov", name: "Try SGOV", kind: "token", address: EXAMPLES[1].address, icon: "chart", tone: "orange" },
  { id: "gld", name: "Try GLD", kind: "token", address: EXAMPLES[0].address, icon: "chart", tone: "teal" },
  { id: "wallet", name: "Wallet", kind: "wallet", address: "", icon: "wallet", tone: "pink" },
  { id: "token", name: "Token", kind: "token", address: "", icon: "token", tone: "violet" },
];

/** The field in the hero: paste an address, watch the reading, read the page. */
export function Ask() {
  const [tab, setTab] = useState(TABS[3]);
  const [value, setValue] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const r = useReading(asked);
  const out = useRef<HTMLDivElement>(null);
  const pick = (t: (typeof TABS)[number]) => {
    setTab(t);
    setWrong(false);
    if (t.address || TABS.some((x) => x.address === value)) setValue(t.address);
  };
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const address = value.trim();
    if (!isAddress(address)) return setWrong(true);
    setWrong(false);
    setAsked(keyOf(tab.kind, address));
    void start(tab.kind, address, true);
  };
  useEffect(() => {
    if (asked) out.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [asked]);

  return (
    <div className="ask" id="read">
      <div className="ask-tabs" role="group" aria-label="What to read">
        {TABS.map((t) => <button key={t.id} type="button" className={`tone-${t.tone}`} aria-pressed={tab.id === t.id} onClick={() => pick(t)}><Icon name={t.icon} size={14} />{t.name}</button>)}
      </div>
      <form className="ask-box" onSubmit={go} noValidate>
        <div className="ask-main">
          <input value={value} onChange={(e) => { setValue(e.target.value); setWrong(false); }} placeholder={tab.kind === "token" ? "Paste a token address, 0x…" : "Paste a wallet address, 0x…"} aria-label={tab.kind === "token" ? "Token address" : "Wallet address"} aria-invalid={wrong} autoComplete="off" spellCheck={false} maxLength={60} />
          <p className="ask-free"><b>No charge</b>no account either</p>
          <button className="btn btn-lime" disabled={r.busy}>{r.busy ? "Reading" : "Read it"}</button>
          <Link href="/app" className="btn btn-dark hero-second"><Icon name="clock" />Do it nightly</Link>
        </div>
        <div className="ask-foot">
          <div><span>Asked of the chain<b>one address, one day back</b></span></div>
          <div><span>kept<b>10 minutes, in memory</b></span><span>signed<b>nothing</b></span><span>model cost<b>$0</b></span></div>
        </div>
      </form>
      {wrong ? <p className="ask-error" role="alert">That is not an address yet. It starts with 0x and has 40 more characters.</p> : null}
      <div ref={out}>
        {r.error ? <p className="ask-error" role="alert">{r.error}</p> : null}
        {r.section ? <div className="card ask-out"><SectionView s={r.section} readAt={r.readAt} /></div> : r.busy ? <div className="card ask-out"><StepList steps={r.steps} busy /></div> : null}
      </div>
      <noscript><p className="ask-error">Reading an address needs JavaScript. All other pages can be read without it.</p></noscript>
    </div>
  );
}
