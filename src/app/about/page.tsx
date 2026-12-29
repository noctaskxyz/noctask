import Link from "next/link";
import { BRAND, INDEPENDENT } from "@/config/brand";
import { Hero, meta, Prose } from "@/components/site/Page";
import { Under } from "@/components/site/Parts";

export const metadata = meta("/about", "Why it exists", "NOCTASK reads your watchlist on Robinhood Chain at night, so that the morning starts with one page.");
export default function Page() {
  return (
    <>
      <Hero scene="desk" icon="page" label="Background" title={<>Forty open tabs, or <span style={{ color: "var(--orange)" }}>one page</span></>} buttons={<><Link className="btn btn-lime" href="/app">Open the desk</Link><Link className="btn btn-dark" href="/how">One night</Link></>}>The chain does not close at six. You do. {BRAND.name} takes the hours in between and gives them back as one page.</Hero>
      <Prose parts={[
        { id: "why", title: "The trouble with mornings", body: <><p>Whoever follows a few tokens starts the day by asking the same things again. Did the owner change? Did somebody move a large amount? Is the pool still as deep? Each answer is public, and each sits on another page.</p><p>Feeds do not help, because they show what is loud. What stayed the same is just as useful, and nobody posts it.</p></> },
        { id: "what", title: "What we made of it", body: <p>A list, an hour and a ceiling. In the morning there is a page with what changed since the last one, in a fixed order, with a link for each line. If something could not be read, it says so.</p> },
        { id: "rules", title: "Rules we keep", body: <ul><li>Read only. No trading, no custody, no transaction.</li><li>Code writes every line. A model may only choose which ones stand at the top.</li><li>The ceiling is checked before money is spent.</li><li>What does not work yet is called planned, and what is only an idea is called a concept.</li></ul> },
        { id: "who", title: "Who runs it", body: <><p>The {BRAND.name} team. {INDEPENDENT} The tokens in the example were chosen because Robinhood itself issues them; that is no endorsement in either direction.</p>{BRAND.hasX ? <p>Find us on X as <a href={BRAND.x} target="_blank" rel="noreferrer">{BRAND.xHandle}</a>.</p> : null}<p style={{ marginTop: 20 }}><Under href="/plan">What comes next</Under></p></> },
      ]} />
    </>
  );
}
