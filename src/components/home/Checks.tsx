"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { CHECKS, type Check } from "@/config/checks";
import { LIMITS, usd, WORST_SUMMARY } from "@/config/limits";
import { EXAMPLES } from "@/config/places";
import { keyOf, useReading } from "@/components/report/reading";
import { Dots } from "@/components/site/Dots";
import { Icon, type IconName } from "@/components/site/Icon";

const GROUPS = [
  { name: "Market", icon: "chart", scene: "watcher", said: "price, trades, pool" },
  { name: "Holders", icon: "token", scene: "coin", said: "supply, moves, wallets" },
  { name: "Contract", icon: "page", scene: "scan", said: "owner, code, pause" },
  { name: "Wallet", icon: "wallet", scene: "purse", said: "balances, approvals" },
] as const satisfies readonly { name: Check["group"]; icon: IconName; scene: string; said: string }[];
const tone = (g: string) => CHECKS.find((c) => c.group === g)!.tone;

function Card({ c, on, pick, copy }: { c: Check; on: boolean; pick: (c: Check) => void; copy?: boolean }) {
  return (
    <button type="button" className={`check tone-${c.tone}`} aria-pressed={on} onClick={() => pick(c)} tabIndex={copy ? -1 : 0} aria-hidden={copy || undefined}>
      <p><span className="tone" style={{ display: "inline" }}>{c.kind === "token" ? "Token" : "Wallet"}</span><i>{c.group}</i></p>
      <strong>{c.name}</strong>
      <span>{c.reads}</span>
    </button>
  );
}
function Belt({ list, on, pick, back, still, t }: { list: Check[]; on: string; pick: (c: Check) => void; back?: boolean; still: boolean; t: number }) {
  const row = [...list, ...list];
  return (
    <div className={`belt${back ? " belt-back" : ""}${still ? " belt-still" : ""}`} style={{ "--t": `${t}s` } as React.CSSProperties}>
      <div className="belt-in">{[...row, ...row].map((c, i) => <Card key={i} c={c} on={on === c.id} pick={pick} copy={i >= list.length} />)}</div>
    </div>
  );
}

export function Checks() {
  const [group, setGroup] = useState<string>("All");
  const [word, setWord] = useState("");
  const [still, setStill] = useState(false);
  const [c, setC] = useState(CHECKS[0]);
  const [tasks, setTasks] = useState(3);
  const [nights, setNights] = useState(30);
  const find = useDeferredValue(word.trim().toLowerCase());
  const filtered = CHECKS.filter((x) => (group === "All" || x.group === group) && `${x.name} ${x.reads} ${x.group} ${x.kind}`.toLowerCase().includes(find));
  const moving = group === "All" && !find;
  const example = useReading(keyOf("token", EXAMPLES[0].address)).section;
  const line = c.kind === "token" ? example?.facts.find((f) => f.id === c.line) : undefined;
  const most = WORST_SUMMARY * tasks;
  return (
    <>
      <div className="shelf rv">
        <div className="shelf-four">
          {GROUPS.map((g) => (
            <button key={g.name} type="button" className={`card tone-${tone(g.name)}`} data-stage="" data-lit="" aria-pressed={group === g.name} onClick={() => { setGroup(g.name); setC(CHECKS.find((x) => x.group === g.name)!); }}>
              <Dots scene={g.scene} pitch={3} />
              <b><Icon name={g.icon} />{CHECKS.filter((x) => x.group === g.name).length} {g.name.toLowerCase().replace(/s$/, "")} checks</b>
              <span>{g.said}</span>
            </button>
          ))}
        </div>
        <div className="card shelf-big" data-stage="">
          <Dots scene="desk" />
          <div className="shelf-text"><p><strong>{CHECKS.length}</strong> checks behind a page</p><p>Several checks share a line of the report. The list is the code&apos;s own list, not a wish list.</p></div>
        </div>
      </div>
      <div className="tools">
        <div className="seg" role="group" aria-label="Kind of check">
          {["All", ...GROUPS.map((g) => g.name)].map((g) => <button key={g} type="button" className={g === "All" ? "" : `tone-${tone(g)}`} aria-pressed={group === g} onClick={() => setGroup(g)}>{g === "All" ? null : <i className="sq" />}{g} <small className="micro">{g === "All" ? CHECKS.length : CHECKS.filter((x) => x.group === g).length}</small></button>)}
        </div>
        <div>
          <label className="find"><Icon name="search" /><input value={word} onChange={(e) => setWord(e.target.value)} placeholder="Find a check" aria-label="Find a check" maxLength={40} /></label>
          <button type="button" className="btn btn-dark" style={{ height: 42 }} aria-pressed={still} onClick={() => setStill(!still)}><Icon name={still ? "play" : "pause"} size={13} />{still ? "Move" : "Hold still"}</button>
        </div>
      </div>
      <div className="belts" data-testid="belts">
        {moving ? (
          <>
            <Belt list={CHECKS.slice(0, 6)} on={c.id} pick={setC} still={still} t={96} />
            <Belt list={CHECKS.slice(6, 11)} on={c.id} pick={setC} still={still} back t={82} />
            <Belt list={CHECKS.slice(11)} on={c.id} pick={setC} still={still} t={88} />
          </>
        ) : filtered.length ? <div className="grid-still">{filtered.map((x) => <Card key={x.id} c={x} on={c.id === x.id} pick={setC} />)}</div> : <p className="quiet">No check has that word. The full list is under All.</p>}
      </div>
      <div className={`card ticket tone-${c.tone} rv`} data-lit="" aria-live="polite">
        <div className="trio">
          <div className="tone-lime">
            <h4>What summaries could cost</h4>
            <label className="slide"><span>Tasks each night<output>{tasks}</output></span><input type="range" min={1} max={LIMITS.tasks} value={tasks} style={{ "--at": `${((tasks - 1) / (LIMITS.tasks - 1)) * 100}%` } as React.CSSProperties} onChange={(e) => setTasks(+e.target.value)} /></label>
            <label className="slide"><span>Nights<output>{nights}</output></span><input type="range" min={1} max={31} value={nights} style={{ "--at": `${((nights - 1) / 30) * 100}%` } as React.CSSProperties} onChange={(e) => setNights(+e.target.value)} /></label>
            <div className="sums"><p><b>{usd(most, 4)}</b>one night</p><p><b>{usd(most * nights, 3)}</b>{nights} {nights === 1 ? "night" : "nights"}</p><p className="tone"><b>$0</b>you pay today</p></div>
            <p className="micro">The highest possible price, with every request at full length.</p>
          </div>
          <div>
            <h4><i className="sq" />{line ? `${example!.item.label}, read just now` : "In a report"}</h4>
            {line ? <><p className="shown">{line.text}</p><p className="fact-foot">{line.sources.slice(0, 2).map((s, i) => <a key={i} href={s.href} target="_blank" rel="noreferrer">{s.label}<Icon name="out" size={11} /></a>)}</p></> : <p className="shown">{c.kind === "wallet" ? "This one belongs to wallets. Paste an address at the top of the page to see it filled in." : "The example above fills this in as soon as its reading is done."}</p>}
          </div>
          <div>
            <h3>{c.name}</h3>
            <dl>
              <div className="row"><dt>Asked of the chain</dt><dd>{c.reads}</dd></div>
              <div className="row"><dt>Set against</dt><dd>{c.against}</dd></div>
              <div className="row"><dt>Boundary</dt><dd>{c.limit}</dd></div>
            </dl>
            <div className="btns"><Link href="/app" className="btn btn-lime">Watch it nightly</Link><Link href="/method" className="btn btn-dark">The method</Link></div>
          </div>
        </div>
        <div className="ticket-foot"><span>written by<b>code, not by a model</b></span><span>true for<b>one block</b><b style={{ color: "var(--text-3)" }}>with a link to it</b></span></div>
      </div>
      <div className="after"><Link className="under" href="/method">Every check and its boundary</Link><span>Choose a card to see what stands behind it.</span></div>
    </>
  );
}
