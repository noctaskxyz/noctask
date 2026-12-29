"use client";

import { useEffect, useState } from "react";
import { explorer } from "@/config/brand";
import { usd } from "@/config/limits";
import { Dots } from "@/components/site/Dots";
import { Icon, type IconName } from "@/components/site/Icon";
import { Title } from "@/components/site/Page";

type S = { at: number; chain: { block: number; time: number } | null; store: string; model: string; push: string; nights: string; lastTick: number | null; places: { used: number; of: number } | null; spent: { day: number; dayCap: number; month: number; monthCap: number } | null };
const GOOD = ["answers", "configured", "on"];
export function StatusBoard() {
  const [s, setS] = useState<S | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let off = false;
    fetch("/api/status").then((r) => (r.ok ? r.json() : Promise.reject())).then((v: S) => { if (!off) { setS(v); setFailed(false); } }).catch(() => { if (!off) setFailed(true); });
    return () => { off = true; };
  }, [turn]);
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) setTurn((n) => n + 1); }, 30_000);
    return () => clearInterval(t);
  }, []);
  const parts: [IconName, string, string][] = s ? [["link", "Robinhood Chain", s.chain ? "answers" : "no answer"], ["save", "Store for accounts", s.store], ["page", "Model for summaries", s.model], ["bell", "Browser notes", s.push], ["clock", "Night clock", s.nights]] : [];
  const bad = parts.filter((p) => p[2] === "no answer").length;
  const missing = parts.filter((p) => !GOOD.includes(p[2]) && p[2] !== "no answer").length;
  const said = failed ? "This page cannot reach its own server" : !s ? "Asking" : bad ? `${bad === 1 ? "One part does" : `${bad} parts do`} not answer` : missing ? "Works, with parts switched off" : "All parts answer";
  return (
    <>
      <Title icon="chart" tone="lime" title="Service state" end={<button type="button" className="btn btn-dark" onClick={() => setTurn((n) => n + 1)}>Ask again</button>}>Asked when you opened this page, and every 30 seconds after.</Title>
      <div className="plain">
        <div className="two">
          <section className="card panel">
            <h2>Parts</h2>
            {parts.map(([icon, name, v]) => <div key={name} className="row"><span style={{ display: "flex", gap: 10, alignItems: "center" }}><Icon name={icon} />{name}</span><span className={`chip state ${GOOD.includes(v) ? "state-live" : ""}`} data-part={name}><i className="sq" />{v}</span></div>)}
            {!s ? <p>{failed ? "No answer." : "Waiting for the first answer."}</p> : null}
            <p className="micro" style={{ marginTop: 12 }}>&quot;Configured&quot; means that a key is set. Whether OpenRouter takes it is only known after the first summary.</p>
          </section>
          <section className="card panel tone-teal" data-stage="" aria-live="polite">
            <h2 style={{ fontSize: 30, letterSpacing: "-.04em" }}>{said}</h2>
            <div style={{ position: "relative", height: 190, margin: "0 0 18px" }}><Dots scene="clock" className="fill" /></div>
            <div className="brief-head">
              <p><b>{s?.chain ? s.chain.block.toLocaleString("en-US") : "…"}</b>{s?.chain ? <a href={explorer.block(s.chain.block)} target="_blank" rel="noreferrer">newest block</a> : "newest block"}</p>
              <p><b>{s?.lastTick ? `${Math.max(0, Math.round((s.at - s.lastTick) / 1000))} s` : "none"}</b>since the night clock looked</p>
              <p><b>{s?.spent ? usd(s.spent.day, 4) : "none"}</b>spent today{s?.spent ? ` of ${usd(s.spent.dayCap, 2)}` : ""}</p>
              <p><b>{s?.spent ? usd(s.spent.month, 4) : "none"}</b>spent this month{s?.spent ? ` of ${usd(s.spent.monthCap, 0)}` : ""}</p>
            </div>
            <p className="micro">{s?.places ? `${s.places.used} of ${s.places.of} places of the first stage are taken. ` : ""}Money figures come from the counter that also enforces the limits, and include amounts that are held right now.</p>
          </section>
        </div>
      </div>
    </>
  );
}
