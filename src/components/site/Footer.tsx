import Link from "next/link";
import { BRAND, CHAIN, hasGithub, INDEPENDENT, NO_ADVICE } from "@/config/brand";
import { GROUPS, PLAIN } from "@/config/nav";
import { Dots } from "@/components/site/Dots";
import { Icon, XGlyph } from "@/components/site/Icon";
import { Brand } from "@/components/site/Mark";
import { Divider } from "@/components/site/Parts";

const TONES = ["violet", "blue", "teal", "orange", "pink"];
export function Footer() {
  return (
    <footer className="foot">
      <Divider shape="left" tone="teal" />
      <div className="wrap">
        <div className="foot-frame" data-stage="">
          <div className="foot-top">
            <nav className="foot-cols" aria-label="Footer">
              {GROUPS.map((g, n) => (
                <div key={g.name}>
                  <h2>{g.name}</h2>
                  <ul>
                    {[...g.cards, ...g.items, ...(n === 1 ? PLAIN : [])].map((x, i) => <li key={x.href}><i className={`sq tone-${TONES[(i + n) % 5]}`} /><Link href={x.href}>{x.name}</Link></li>)}
                  </ul>
                </div>
              ))}
            </nav>
            <div className="foot-id">
              <Brand big />
              <p>{BRAND.tagline} {INDEPENDENT} {NO_ADVICE}</p>
              <p className="foot-chips">
                {BRAND.hasX ? <a className="chip" href={BRAND.x} target="_blank" rel="noreferrer"><XGlyph />{BRAND.xHandle}</a> : null}
                {hasGithub ? <a className="chip" href={BRAND.github} target="_blank" rel="noreferrer"><Icon name="link" size={13} />Source code</a> : null}
                <a className="chip" href={CHAIN.explorer} target="_blank" rel="noreferrer"><Icon name="out" size={13} />Block explorer</a>
                <Link className="chip" href="/status"><Icon name="chart" size={13} />Service state</Link>
              </p>
            </div>
          </div>
          <Dots scene="horizon" className="foot-art" />
          <p className="foot-tags">
            <span className="chip"><em>network</em>{CHAIN.name}</span>
            <span className="chip"><em>rights</em>read only</span>
            <span className="chip"><em>motto</em>{BRAND.slogan}</span>
          </p>
        </div>
        <div className="foot-end"><a className="btn btn-dark btn-small" href="#top">Up again<Icon name="up" size={13} /></a><span>© 2026 {BRAND.name}</span></div>
      </div>
    </footer>
  );
}
