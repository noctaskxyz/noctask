"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LIMITS, usd } from "@/config/limits";
import { EXAMPLES } from "@/config/places";
import { FactList, saveFile, StepList, Summary, WindowLine } from "@/components/report/Lines";
import { keyOf, start, useReading } from "@/components/report/reading";
import { Icon, type IconName } from "@/components/site/Icon";
import { Mark } from "@/components/site/Mark";

const VIEWS = [["page", "Front page", "page"], ["changed", "What moved", "change"], ["same", "Same or not read", "same"], ["log", "Work log", "list"], ["cost", "Bill", "meter"]] as const satisfies readonly (readonly [string, string, IconName])[];

/** The public example, read from the chain while the visitor looks at it. */
export function Example() {
  const [at, setAt] = useState(0);
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("page");
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const { address, label } = EXAMPLES[at];
  const r = useReading(keyOf("token", address));
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { rootMargin: "300px" });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => { if (seen) void start("token", address); }, [seen, address]);
  useEffect(() => { body.current?.scrollTo({ top: 0 }); }, [view, at]);

  const s = r.section;
  const changed = s?.facts.filter((f) => f.state === "changed") ?? [];
  const same = s?.facts.filter((f) => f.state !== "changed") ?? [];
  const still = same.some((f) => f.state === "unread") ? "No move was found, but some lines could not be read." : "Nothing moved in these 24 hours.";
  const buttons = (rail: boolean) => VIEWS.map(([id, name, icon]) => <button key={id} type="button" aria-pressed={view === id} aria-label={rail ? name : undefined} title={rail ? name : undefined} onClick={() => setView(id)}>{rail ? <Icon name={icon} size={18} /> : name}</button>);
  return (
    <div ref={box}>
      <div className="tabs-mid" role="group" aria-label="Example token">
        {EXAMPLES.map((e, i) => <button key={e.address} type="button" className={i ? "tone-blue" : "tone-violet"} aria-pressed={at === i} onClick={() => setAt(i)}><i className="sq" />{e.label}, {e.note.toLowerCase()}</button>)}
      </div>
      <div className="window rv" data-testid="example">
        <div className="window-in">
          <div className="window-body" ref={body} tabIndex={0} role="region" aria-label={`Example report for ${label}`}>
            <div className="window-said"><span>{VIEWS.find((v) => v[0] === view)![1]}</span><span>{r.readAt ? `Read ${new Date(r.readAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}, a new reading each hour somebody looks` : r.busy ? "Reading now" : ""}</span></div>
            <p className="bubble">What happened to {label} since yesterday?</p>
            {!s ? (
              r.error ? <div className="stack"><p className="ask-error" role="alert">{r.error}</p><p><button type="button" className="btn btn-dark" onClick={() => start("token", address, true)}>Ask again</button></p></div>
                : r.busy ? <StepList steps={r.steps} busy /> : <p className="quiet">The example is read from Robinhood Chain when this window comes into view. It needs JavaScript.</p>
            ) : view === "page" ? (
              <div className="stack"><h3>{s.item.label}: {changed.length} of {s.facts.length} lines moved</h3><WindowLine s={s} /><Summary s={s} /><FactList facts={changed.slice(0, 4)} empty={still} /></div>
            ) : view === "changed" ? <FactList facts={changed} empty={still} />
              : view === "same" ? <FactList facts={same} empty="Every line moved." />
              : view === "log" ? <StepList steps={s.steps} />
              : (
                <dl>
                  <div className="row"><dt>Chain questions</dt><dd>{s.reads}, free of charge</dd></div>
                  <div className="row"><dt>Choice of lines by the model</dt><dd>{usd(s.nano, 6)}</dd></div>
                  <div className="row"><dt>Tokens in and out</dt><dd>{s.tokens ? `${s.tokens.input} and ${s.tokens.output}` : "none used"}</dd></div>
                  <div className="row"><dt>Daily cap of this example</dt><dd>{usd(LIMITS.exampleDayNano, 2)}</dd></div>
                </dl>
              )}
          </div>
          <div className="rail" role="group" aria-label="Views of the report">
            <span className="rail-mark"><Mark size={26} /></span>
            {buttons(true)}
            <button type="button" aria-label="Save this report as a file" title="Save as file" disabled={!s} onClick={() => s && saveFile(`noctask-${label.toLowerCase()}-${s.window.to.number}.json`, { section: s, readAt: r.readAt })}><Icon name="save" size={18} /></button>
            <span className="rail-mark rail-end">{s ? s.reads : ""}</span>
          </div>
        </div>
        <span className="window-tag">{s ? `${s.reads} chain questions, model cost ${usd(s.nano, 5)}` : r.busy ? `${r.steps.at(-1)?.reads ?? 0} chain questions so far` : "Not a sample: read on request"}</span>
      </div>
      <div className="window-foot">
        <div className="tabs-mid tabs-plain" role="group" aria-label="Part of the report">{buttons(false)}</div>
        <Link href="/app" className="btn btn-lime">Get one for your list</Link>
        <p className="micro">Stock tokens issued by Robinhood, used because they advertise nobody. No connection, no endorsement.</p>
      </div>
    </div>
  );
}
