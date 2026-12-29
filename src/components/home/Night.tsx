"use client";

import { useEffect, useRef, useState } from "react";
import { Dots } from "@/components/site/Dots";
import { Icon } from "@/components/site/Icon";

const STEPS = ["Hour strikes", "Chain is read", "Page is made", "You wake up"];
const EACH = 3.2;

/** The night as a moving picture with four stops. It runs by itself until someone picks a stop or holds it. */
export function Night() {
  const [step, setStep] = useState(0);
  const [hold, setHold] = useState(false);
  const clock = useRef(0);
  const held = useRef(false);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      clock.current = EACH * 3.8;
      return;
    }
    let raf = 0;
    let last = performance.now();
    const run = (now: number) => {
      raf = requestAnimationFrame(run);
      const d = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (held.current) return;
      clock.current += d;
      setStep(Math.floor((clock.current / EACH) % 4));
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, []);
  const go = (i: number) => {
    clock.current = (Math.floor(clock.current / EACH / 4) * 4 + i + 0.72) * EACH;
    setStep(i);
    held.current = true;
    setHold(true);
  };
  return (
    <>
      <div className="night rv" data-stage="">
        <Dots scene="press" clock={clock} />
        <p className="night-tag night-a tone-pink"><b><i className="sq" />Bedside</b>a page, once</p>
        <p className="night-tag night-b"><b><i className="sq" />{STEPS[step]}</b></p>
        <p className="night-tag night-c tone-teal"><b><i className="sq" />Robinhood Chain</b>two blocks, compared</p>
      </div>
      <div className="under-three"><div><b>You</b>asleep, nothing to sign</div><div><b>NOCTASK</b>writes the lines, then sorts them</div><div><b>The chain</b>public records only</div></div>
      <div className="night-tools">
        <div><button type="button" className="btn btn-dark" aria-pressed={hold} onClick={() => { held.current = !hold; setHold(!hold); }}><Icon name={hold ? "play" : "pause"} size={13} />{hold ? "Run" : "Hold"}</button>
          <div className="seg" role="group" aria-label="Moment of the night">{STEPS.map((s, i) => <button key={s} type="button" aria-pressed={step === i} onClick={() => go(i)}><i>{i + 1}</i>{s}</button>)}</div>
        </div>
        <div><span className="chip">Transactions<b className="tone-violet tone">none</b></span><span className="chip">Your keys<b className="tone-violet tone">never asked</b></span></div>
      </div>
    </>
  );
}
