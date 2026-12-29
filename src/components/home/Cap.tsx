"use client";

import { useState } from "react";
import { LIMITS, MODEL, usd, WORST_SUMMARY } from "@/config/limits";
import { Under } from "@/components/site/Parts";

/** What one night can pay for under each cap. All figures come from the same numbers the server uses. */
export function Cap() {
  const [cap, setCap] = useState<number>(LIMITS.nightChoices[1]);
  const fits = Math.min(LIMITS.tasks, Math.floor(cap / WORST_SUMMARY));
  return (
    <div className="card buys">
      <header>
        <h3>One night under this cap</h3>
        <div className="seg" role="group" aria-label="Spending cap for one night">{LIMITS.nightChoices.map((n) => <button key={n} type="button" aria-pressed={cap === n} onClick={() => setCap(n)}>{usd(n, 3)}</button>)}</div>
      </header>
      <div className="buys-grid" aria-live="polite">
        <div className="tone-violet"><span>Summaries at the highest price</span><strong data-testid="cap-fits">{fits} of {LIMITS.tasks}</strong><b>{fits < LIMITS.tasks ? "then the model is not asked" : "every task is covered"}</b></div>
        <div className="tone-pink"><span>Lines from the chain</span><strong>All</strong><b>they are never cut by the cap</b></div>
        <div className="tone-teal"><span>Held before each summary</span><strong>{usd(WORST_SUMMARY, 5)}</strong><b>the most it can cost</b></div>
        <div className="tone-orange"><span>Can a night go over?</span><strong>No</strong><b>the call is not made</b></div>
      </div>
      <footer><Under href="/limits">All limits in one table</Under><span className="micro">{MODEL.name} by {MODEL.provider} through {MODEL.router}, price of {MODEL.priceDate}</span></footer>
    </div>
  );
}
