import { CHAIN } from "@/config/brand";
import { LIMITS, MODEL } from "@/config/limits";
import { meta, Out, Prose, Title } from "@/components/site/Page";

export const metadata = meta("/privacy", "Privacy", "What NOCTASK keeps, who else sees something, and how to delete it.");
export default function Page() {
  return (
    <>
      <Title icon="eye" tone="blue" title="Privacy">What stays here, who else sees something, and how it goes away.</Title>
      <Prose parts={[
        { id: "none", title: "Without an account", body: <p>An address you paste is used for the reading and then stays in the memory of the server for about ten minutes, so that the same question is not asked twice. It is not written to a store or a log. There are no trackers and no advertising here.</p> },
        { id: "account", title: "With an account", body: <><p>Kept under your wallet address: your list, hour, time zone and ceiling, up to {LIMITS.keepNights} nights of pages, the values the next night compares with, and, if you allowed notes, the push address of your browser.</p><p>A sign-in lasts seven days in a cookie that scripts cannot read. The store holds only a hash of it. A sign-in text that is never signed is forgotten after five minutes. If nobody opens the desk for {LIMITS.idleDays} days, the account is deleted and its place is free again. The operator of the server can technically read the store.</p></> },
        { id: "others", title: "Who else sees something", body: <ul><li>Nodes of {CHAIN.name} see which addresses the server asks about, not who asked.</li><li>When a summary is ordered, the changed lines of a report go to {MODEL.router}, which passes them to {MODEL.provider}. Both companies receive them. Such a line can name addresses and amounts from the chain, but not the names strangers gave their tokens. Your list, your IP and the wallet you sign in with are not sent; a line can still name an address of yours if it took part in a move on the chain.</li><li>Each of these requests asks {MODEL.router} to use {MODEL.provider} and nobody else, and only where requests are not used for training. {MODEL.provider} may still keep requests and answers for a time, to prevent abuse. {MODEL.router} says that it keeps counts and times of a request but not its content, unless an account turns that on or the law on child abuse material requires it, and that it sorts a small sample of requests by topic without a name. The rules of both apply: <Out href="https://openrouter.ai/docs/guides/privacy/data-collection">{MODEL.router}</Out>, <Out href="https://openai.com/policies/privacy-policy/">{MODEL.provider}</Out>.</li><li>The push service of your browser sees that a note was sent. The text never says what is in the page.</li><li>The server and a proxy in front of it handle your IP address. For rate limits a shortened form is a counter name for up to an hour. When a new account is made, its network is counted for up to a day. Neither is put beside your list.</li></ul> },
        { id: "browser", title: "In your browser", body: <p>The name and address of the wallet you connected, so that you stay connected after a reload. Disconnect removes it.</p> },
        { id: "delete", title: "Delete", body: <p>&quot;Delete everything&quot; on the desk removes your list, settings, pages, saved values, push addresses, the counters under your wallet and the sign-ins of all your browsers from our store. A night that is running stops and takes back what it wrote. What stays: money counters of the whole service, for up to 40 days, and rate limits per network, for up to a day. Neither names a wallet.</p> },
      ]} />
    </>
  );
}
