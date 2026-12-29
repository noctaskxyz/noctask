import { Dots } from "@/components/site/Dots";
import { meta, Title } from "@/components/site/Page";
import { Chip } from "@/components/site/Parts";

export const metadata = meta("/changelog", "Changes", "What was added to NOCTASK, by date.");
export default function Page() {
  return (
    <>
      <Title icon="change" tone="orange" title="Changes">What was added, newest first.</Title>
      <div className="plain">
        <div className="two">
          <div className="card" data-stage="" style={{ minHeight: 340 }}><Dots scene="pages" className="fill" /></div>
          <article className="card panel tone-blue">
            <h2>First version<small>28 December 2026</small></h2>
            <p className="chips" style={{ marginBottom: 14 }}><Chip tone="blue">Desk</Chip><Chip>Readings</Chip><Chip>Pages</Chip></p>
            <div className="prose" style={{ display: "block", padding: 0 }}><ul>
              <li>Read any Robinhood Chain token or wallet without an account.</li>
              <li>Watchlist of up to five addresses with a night hour, a time zone and a ceiling.</li>
              <li>One page per night with what changed, sources, log and bill.</li>
              <li>A model that picks up to three finished lines for the top of the page. It writes no text.</li>
              <li>Inbox, browser notes, save as file, and a script that works the figures out again.</li>
              <li>A button that deletes everything.</li>
            </ul></div>
            <h2 style={{ marginTop: 28 }}>Corrected before the opening<small>28 December 2026</small></h2>
            <div className="prose" style={{ display: "block", padding: 0 }}><ul>
              <li>The price comes from the pool with the most real money, and pools that disagree are said to disagree.</li>
              <li>&quot;The same&quot; and &quot;none&quot; are only written when every question behind them was answered.</li>
              <li>Approvals through Permit2 are read.</li>
              <li>Deleting also works while a night is running, and ends every sign-in.</li>
            </ul></div>
          </article>
        </div>
      </div>
    </>
  );
}
