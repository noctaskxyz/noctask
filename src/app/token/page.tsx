import Link from "next/link";
import { BRAND, CHAIN, explorer, NO_ADVICE, TOKEN_LIVE } from "@/config/brand";
import { CopyAddress } from "@/components/site/CopyAddress";
import { Hero, meta, Prose } from "@/components/site/Page";
import { State } from "@/components/site/Parts";

export const metadata = meta("/token", `${BRAND.symbol}`, TOKEN_LIVE ? `The address of ${BRAND.symbol} on Robinhood Chain, and what the token does today.` : `${BRAND.symbol} has not launched. This page will show its only address.`);
export default function Page() {
  return (
    <>
      <Hero scene="coin" icon="token" label="Token" aside={BRAND.symbol} title={TOKEN_LIVE ? <><span style={{ color: "var(--blue)" }}>{BRAND.symbol}</span> has one address</> : <><span style={{ color: "var(--blue)" }}>{BRAND.symbol}</span> has not launched</>}>{TOKEN_LIVE ? "Compare every character before you use it anywhere." : "No address exists yet. When it does, it appears here before anywhere else."}</Hero>
      <Prose parts={[
        { id: "address", title: "Address", body: <><div className="address-bar"><code>{TOKEN_LIVE ? BRAND.ca : "To be announced"}</code>{TOKEN_LIVE ? <><CopyAddress value={BRAND.ca} /><a className="btn btn-dark btn-small" href={explorer.token(BRAND.ca)} target="_blank" rel="noreferrer">Explorer</a></> : <State now="planned" />}</div><p>{CHAIN.name}, chain id {CHAIN.id}. The same value is served as data at <a href="/token.json">/token.json</a>. A token with this name and another address is an imitation.</p></> },
        { id: "today", title: "What it does today", body: <p>Nothing on this site asks for it. The watchlist, the pages and readings are the same with or without {BRAND.symbol}.</p> },
        { id: "features", title: "Token features (concept)", body: <><table className="table"><tbody><tr><td>Credits</td><td>A lower price for paid work</td><td><State now="concept" /></td></tr><tr><td>Slots</td><td>More tasks side by side</td><td><State now="concept" /></td></tr><tr><td>Queue</td><td>An earlier place at busy hours</td><td><State now="concept" /></td></tr></tbody></table><p>None of these is built, and none can be until people pay for work, which is itself only <Link href="/plan">planned</Link>. They may change or be dropped.</p></> },
        { id: "careful", title: "Read this first", body: <p>{NO_ADVICE} A token can lose all of its value. {BRAND.name} makes no promise about its price and shares no income with holders. Nobody from {BRAND.name} will write to you first.</p> },
      ]} />
    </>
  );
}
