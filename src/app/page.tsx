import Link from "next/link";
import { BRAND, CHAIN, explorer, shortAddress, TOKEN_LIVE } from "@/config/brand";
import { CHECKS, type Tone } from "@/config/checks";
import { FAQ } from "@/config/faq";
import { LIMITS, MODEL, usd, WORST_SUMMARY } from "@/config/limits";
import { PLAN } from "@/config/plan";
import { Ask } from "@/components/home/Ask";
import { Cap } from "@/components/home/Cap";
import { Checks } from "@/components/home/Checks";
import { Example } from "@/components/home/Example";
import { Night } from "@/components/home/Night";
import { CopyAddress } from "@/components/site/CopyAddress";
import { Dots } from "@/components/site/Dots";
import { Icon, type IconName } from "@/components/site/Icon";
import { Chip, Divider, Head, Row, State, Under } from "@/components/site/Parts";
import type { SceneName } from "@/scene/scenes";

const FEATURES: { w: string; tone: Tone; scene: SceneName; icon: IconName; name: string; chips: string[]; text: string }[] = [
  { w: "w5", tone: "teal", scene: "eye", icon: "eye", name: "Looks, never touches", chips: ["no transactions", "no keys"], text: "The server can only ask the chain questions. There is nothing in it that could sign or send." },
  { w: "w7", tone: "lime", scene: "board", icon: "list", name: "Five things to watch", chips: ["tokens", "wallets", `${LIMITS.tasks} for each user`], text: "Hang up to five addresses on the board. Each one becomes a task, worked through in your order." },
  { w: "w4", tone: "orange", scene: "belt", icon: "check", name: "The model only points", chips: ["no text of its own"], text: "It answers with the names of up to three finished lines. Code puts those lines at the top, word for word." },
  { w: "w4", tone: "blue", scene: "pages", icon: "clock", name: "Your midnight, not ours", chips: ["any time zone", "once a night"], text: "Choose the hour where you live. One page belongs to one date, also when the clocks change." },
  { w: "w4", tone: "violet", scene: "book", icon: "page", name: "A page, not a feed", chips: ["changes first"], text: "What moved comes first. What stayed the same is one tap away, and a line that could not be read says so." },
  { w: "w7", tone: "teal", scene: "links", icon: "link", name: "A block behind each line", chips: ["explorer links", "method shown", "save as file"], text: "Open the transaction, the contract or the block a line came from. Lines that could not be read say exactly that." },
  { w: "w5", tone: "pink", scene: "post", icon: "bell", name: "A knock in the morning", chips: ["browser note", "inbox"], text: "Your browser can tell you the page is ready. The note never says what is in it. Without it, the inbox waits." },
  { w: "w6", tone: "violet", scene: "tube", icon: "meter", name: "Money held up front", chips: [`held ${usd(WORST_SUMMARY, 5)}`, "rest returned"], text: "The highest price is locked first. After the answer, only the real price is counted." },
  { w: "w6", tone: "lime", scene: "steps", icon: "list", name: "Every step on paper", chips: ["time", "questions asked", "cost"], text: "The log shows what was asked, when, the price, and what was left out, together with the reason." },
];
const LATER: { scene: SceneName; tone: Tone; icon: IconName; label: string; text: string; left: string }[] = [
  { scene: "bell", tone: "orange", icon: "bell", label: "Alarm", text: "A note during the night when something you marked happens", left: "Needs checks around the clock" },
  { scene: "steps", tone: "pink", icon: "list", label: "Errand", text: "A question of your own, worked on under the same cap", left: "Needs tighter limits first" },
  { scene: "digest", tone: "teal", icon: "page", label: "Topic", text: "What was said on X about a subject you follow, on the same single page", left: "Posts are paid one by one" },
];

export default function Home() {
  return (
    <>
      <section className="hero" data-stage="">
        <Dots scene="city" className="hero-art" />
        <div className="hero-text">
          <h1><span style={{ color: "var(--lime)" }}>The night shift</span> for your <span style={{ color: "var(--orange)" }}>crypto</span> <span style={{ color: "var(--blue)" }}>research</span></h1>
          <p>Choose Robinhood Chain tokens and wallets, then go to bed. In the morning one page tells you what changed, with a link behind each line.</p>
        </div>
        <Ask />
      </section>

      <section className="band proof">
        <Divider shape="cup" tone="violet" />
        <div className="wrap">
          <div className="proof-top rv">
            <div className="belt" aria-hidden="true"><div className="belt-in">{[...CHECKS, ...CHECKS].map((c, i) => <div key={i} className={`belt-chip tone-${c.tone}`}><Icon name={c.group === "Wallet" ? "wallet" : c.group === "Contract" ? "page" : c.group === "Holders" ? "token" : "chart"} size={18} /><span><b>{c.name}</b>{c.reads}</span></div>)}</div></div>
            <div className="card proof-count"><strong>{CHECKS.length}</strong><div><p><b>Checks for a page</b>read from two blocks</p><div className="ticks" aria-hidden="true">{CHECKS.map((c, i) => <i key={c.id} className={`tone-${c.tone}`} style={{ "--i": (i * 7) % 16 } as React.CSSProperties} />)}</div></div></div>
          </div>
          <div className="card trio rv">
            <div className="tone-blue">
              <h3><i className="sq" />Page each morning</h3>
              <p className="big">1</p>
              <p className="chips"><Chip tone="blue" dot>your hour</Chip><Chip tone="blue" dot>your zone</Chip><Chip tone="blue" dot>your cap</Chip></p>
              <p className="micro">Pages stay in your inbox for {LIMITS.keepNights} nights and are then deleted.</p>
            </div>
            <div className="tone-teal">
              <h3><i className="sq" />Rights over your funds</h3>
              <p className="big">0</p>
              <dl>
                <Row k="Transactions">none in the code</Row>
                <Row k="Signature">one text, to sign in</Row>
                <Row k="Recovery phrase">no field for it</Row>
                <Row k="Trading">not possible here</Row>
              </dl>
              <p style={{ marginTop: 18 }}><Under href="/evidence">How this was tested</Under></p>
            </div>
            <div className="tone-violet">
              <h3><i className="sq" />Highest price of a summary</h3>
              <p className="micro">at most</p>
              <p className="big">{(WORST_SUMMARY / 1e7).toFixed(3)}<small>cents</small></p>
              <div className="cells" aria-hidden="true">
                <span>smallest cap</span><div>{Array.from({ length: 20 }, (_, i) => <i key={i} style={{ background: "#55555c" }} />)}</div>
                <span>one summary</span><div>{Array.from({ length: 20 }, (_, i) => <i key={i} className={i < Math.round((WORST_SUMMARY / LIMITS.nightChoices[0]) * 20) ? "on" : ""} />)}</div>
              </div>
              <p className="micro">{MODEL.name} by {MODEL.provider}, asked through {MODEL.router}: {usd(MODEL.inputUsd * 1e9, 3)} in and {usd(MODEL.outputUsd * 1e9, 2)} out, for a million tokens. Smallest nightly cap {usd(LIMITS.nightChoices[0], 3)}.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="band" id="example">
        <Divider shape="left" tone="violet" />
        <div className="wrap">
          <Head icon="page" label="Breakfast page" tone="violet" title={<><span className="tone">One page at breakfast,</span> built from the chain and nothing else</>}>This window holds a real report on a gold token. It was not prepared: the server looks one day back, and you can open the source of each line.</Head>
          <Example />
        </div>
      </section>

      <section className="band" id="checks">
        <Divider shape="hat" tone="orange" />
        <div className="wrap">
          <Head icon="list" label="Checklist" aside={`${CHECKS.length} entries`} tone="orange" title={<><span className="tone">What the night looks up,</span> and where each answer stops</>}>A figure is only useful if you know what it leaves out. Every check here names its question, its comparison and its boundary.</Head>
          <Checks />
        </div>
      </section>

      <section className="band" id="cap">
        <Divider shape="right" tone="blue" />
        <div className="wrap">
          <Head icon="meter" label="Spending cap" aside="hard stop" tone="blue" title={<><span className="tone">You set the ceiling,</span> the code keeps it</>}>No surprise bill in the morning. If the next summary might not fit, it is not ordered.</Head>
          <div className="half rv">
            <div>
              <ol className="numbered">
                <li><i>1</i><div><h3>Pick a ceiling</h3><p>Between {usd(LIMITS.nightChoices[0], 3)} and {usd(LIMITS.nightChoices.at(-1)!, 2)} for a whole night, changeable at any time.</p></div></li>
                <li><i>2</i><div><h3>The worst case is held</h3><p>Ahead of each request, its highest price is taken off your night, the day and the month in one step.</p></div></li>
                <li><i>3</i><div><h3>Only the real price stays</h3><p>What is left over is returned. If the provider does not say what it used, the full amount counts.</p></div></li>
              </ol>
              <Cap />
            </div>
            <div className="card half-art" data-stage=""><Dots scene="meter" /></div>
          </div>
          <p className="center micro">Also in force: {usd(LIMITS.dayNano, 2)} a day and {usd(LIMITS.monthNano, 0)} a month for all users together.</p>
        </div>
      </section>

      <section className="band" id="features">
        <Divider shape="right" tone="pink" />
        <div className="wrap">
          <Head icon="clock" label="On duty" aside="nine habits" tone="pink" title={<><span className="tone">A careful night worker</span> that writes everything down</>} />
          <div className="bento">
            {FEATURES.map((f) => (
              <article key={f.name} className={`card feat rv ${f.w} tone-${f.tone}`} data-stage="" data-lit="">
                <Dots scene={f.scene} />
                <div className="feat-text">
                  <p className="chips">{f.chips.map((c, i) => <Chip key={c} tone={i === f.chips.length - 1 ? f.tone : undefined}>{c}</Chip>)}</p>
                  <h3><i className="tile"><Icon name={f.icon} size={18} /></i>{f.name}</h3>
                  <p>{f.text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="band" id="night">
        <Divider shape="hat" tone="violet" />
        <div className="wrap">
          <Head icon="clock" label="While you sleep" aside="four moments" tone="violet" title={<><span className="tone">Bedtime to breakfast</span> in four moments</>}>At your hour the server fixes two blocks, compares everything between them, and only then lets a model choose which lines stand at the top.</Head>
          <Night />
          <div className="card notes rv">
            <div><h3>Code before words</h3><p>Lines are computed from chain data by ordinary code. If the model is off, slow or wrong, you still get all of them.</p></div>
            <div><h3>One night, one page</h3><p>A restart in the middle does not order a summary twice. Finished tasks are kept, and the page is saved a single time.</p></div>
            <div className="notes-wide"><div><h3>Checkable by a stranger</h3><p>Save any report, run one script with your own node, and every figure it covers is computed anew without our server.</p></div><i className="tile tone-violet"><Icon name="check" size={18} /></i><Under href="/evidence">What the script covers</Under></div>
          </div>
          <p className="center"><Under href="/how">Follow one night in detail</Under></p>
        </div>
      </section>

      <section className="band" id="stage-two">
        <Divider shape="left" tone="teal" />
        <div className="wrap">
          <Head icon="flag" label="Second stage" aside="planned" tone="teal" title={<><span style={{ color: "var(--orange)" }}>Alarms</span><span style={{ color: "var(--text-3)" }}>,</span> <span style={{ color: "var(--pink)" }}>errands</span> <span style={{ color: "var(--text-3)" }}>and</span> <span className="tone">topics</span> are drawn, not built</>}>These three do not work yet. They are shown so that you can see where this is going, and nothing on your desk pretends otherwise.</Head>
          <div className="trip rv">
            {LATER.map((l, i) => (
              <article key={l.label} className={`card plate tone-${l.tone}`} data-stage="" data-lit="" style={i === 2 ? { minHeight: 560 } : undefined}>
                <Dots scene={l.scene} />
                <Chip tone={l.tone}><Icon name={l.icon} size={13} />{l.label}</Chip>
                <div><h3>{l.text}</h3><p><span>{l.left}</span><em>planned</em></p></div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="band" id="token">
        <Divider shape="right" tone="blue" />
        <div className="wrap">
          <Head icon="token" label="Token" aside={BRAND.symbol} tone="blue" title={TOKEN_LIVE ? <><span className="tone">{BRAND.symbol}</span> is on Robinhood Chain, and the desk runs without it</> : <><span className="tone">{BRAND.symbol}</span> is not out yet, and the desk runs without it</>}>{BRAND.symbol} is the {BRAND.name} token. It opens no door on this site today.</Head>
          <p className="status-line"><State now={TOKEN_LIVE ? "live" : "planned"} />{TOKEN_LIVE ? "The address below is the only one." : "There is no address yet. Do not trust one that says otherwise."}</p>
          <div className="address-bar rv">
            <span>{BRAND.symbol} contract</span><code>{TOKEN_LIVE ? BRAND.ca : "To be announced here first"}</code>
            {TOKEN_LIVE ? <CopyAddress value={BRAND.ca} /> : null}
            <span><i className="sq tone-blue" /> {CHAIN.name} {CHAIN.id}</span>
            {TOKEN_LIVE ? <a className="btn btn-dark btn-small" href={explorer.token(BRAND.ca)} target="_blank" rel="noreferrer">See {shortAddress(BRAND.ca)}<Icon name="out" size={12} /></a> : <Link className="btn btn-dark btn-small" href="/token">Token page</Link>}
          </div>
          <div className="card split tone-blue rv">
            <div className="split-side">
              <div><p>Needed for the desk</p><strong>No</strong><p>watchlist, pages and readings are open to all</p></div>
              <div><p>Features built</p><strong style={{ color: "var(--lime)" }}>0 of 3</strong><p>all three are a concept</p></div>
              <div><p>Network</p><strong>Robinhood Chain</strong><p>the same chain the desk reads</p></div>
            </div>
            <div className="split-main">
              <h3>Token features, as a concept</h3><p>Ideas for later, once people pay for work. None has a date, and each may change or be dropped.</p>
              <p className="huge">Concept</p>
              <div className="dotbar" aria-hidden="true"><i /><i style={{ opacity: 0.8 }} /><i style={{ "--tone": "#a8a8ae" } as React.CSSProperties} /></div>
              <div className="thirds"><div><b>Credits</b>a lower price for paid work</div><div><b>Slots</b>more tasks side by side</div><div><b>Queue</b>an earlier place at busy hours</div></div>
            </div>
          </div>
          <div className="duo rv">
            <article className="card tone-blue" data-stage=""><Dots scene="purse" /><div className="in"><h3><i className="tile"><Icon name="wallet" size={18} /></i>Pay in USDG<State now="planned" /></h3><p>Later a night could be paid from a small balance. Today there is no payment, no deposit address and nothing to top up.</p><Under href="/plan">Where this stands</Under></div></article>
            <article className="card tone-violet" data-stage=""><Dots scene="coin" /><div className="in"><h3><i className="tile"><Icon name="token" size={18} /></i>Use of {BRAND.symbol}<State now="concept" /></h3><p>The ideas above need paid work to exist first. Holding it changes nothing on this site at present.</p><Under href="/token">Read the token page</Under></div></article>
          </div>
        </div>
      </section>

      <section className="band" id="stages">
        <Divider shape="hat" tone="orange" />
        <div className="wrap">
          <Head icon="flag" label="Stages" aside="done and open" tone="orange" title="Built so far, and still on paper">The first stage is on this site. Everything below the line is a plan without a date.</Head>
          <div className="card stages rv" data-stage="">
            <div className="stages-art"><Dots scene="builders" /></div>
            <ol>
              {PLAN.flatMap((p, i) => [
                p.now === "planned" && PLAN[i - 1].now === "live" ? <li key="cut" className="cut">not built yet</li> : null,
                <li key={p.name} className={p.now === "planned" ? "off" : undefined}><em>{i + 1}</em><i className={`sq tone-${p.tone}`} /><span>{p.name}</span><State now={p.now} /></li>,
              ])}
            </ol>
          </div>
          <p className="center"><Under href="/plan">Read the stages</Under></p>
        </div>
      </section>

      <section className="band" id="answers">
        <Divider shape="left" tone="teal" />
        <div className="wrap ask-more">
          <div className="card faq rv">
            {FAQ.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}<i /></summary><p>{a}</p></details>)}
          </div>
          <aside data-stage="">
            <Head icon="book" label="Answers" aside="short ones" tone="teal" side title="Before you switch off the light" />
            <Dots scene="lens" />
          </aside>
        </div>
      </section>

      <section className="band join" data-stage="">
        <Divider shape="cup" tone="lime" />
        <Dots scene="sunrise" />
        <div className="wrap join-in tone-lime">
          <p className="eyebrow"><Icon name="arrow" size={14} /><b>Tonight</b><span>first address</span></p>
          <h2><span>Set it.</span><span>Sleep.</span><span className="tone">Read it.</span></h2>
          <p className="lead">Hang up your first address now, or read the guide before bed.</p>
          <p className="btns"><Link href="/app" className="btn btn-lime">Open the desk</Link><Link href="/docs" className="btn btn-dark"><Icon name="book" />Guide</Link></p>
          <ol className="three">
            <li><i><Icon name="wallet" size={19} /></i><em>1</em><h3>Sign in</h3>One text from your wallet, no form</li>
            <li><i><Icon name="clock" size={19} /></i><em>2</em><h3>Choose</h3>Addresses, an hour and a ceiling</li>
            <li><i><Icon name="page" size={19} /></i><em>3</em><h3>Wake up</h3>Your page is in the inbox</li>
          </ol>
        </div>
      </section>
    </>
  );
}
