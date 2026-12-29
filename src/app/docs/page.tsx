import Link from "next/link";
import { CHAIN, hasGithub, BRAND } from "@/config/brand";
import { LIMITS } from "@/config/limits";
import { meta, Prose, Title } from "@/components/site/Page";

export const metadata = meta("/docs", "Guide", "How to use the NOCTASK desk, read a page, check a figure and run your own server.");
const ENV: [string, string][] = [
  ["KV_REST_API_URL, KV_REST_API_TOKEN", "Redis over REST. Without it there are no accounts, no nights and no summaries; readings still work."],
  ["OPENROUTER_API_KEY", "For the choice of lines at the top. The request goes through OpenRouter to OpenAI. Without it pages hold all lines, without a summary."],
  ["VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT", "For browser notes. Make the pair with the web-push package; the subject is an https address or a mailto address."],
  ["ROBINHOOD_RPC_URL, ROBINHOOD_ARCHIVE_URL", "Nodes of your own. The second must keep old states."],
  ["TRUST_PROXY_HEADERS, CLIENT_IP_HEADER", "1 and the header name, when a proxy stands in front. Without them all visitors share one rate limit and one daily number of new accounts."],
  ["NOCTASK_NIGHTS", "off keeps this server from working nights."],
  ["STORE_KEY_PREFIX", "Another name in front of every key, noctask: by default."],
];
export default function Page() {
  return (
    <>
      <Title icon="book" tone="teal" title="Guide">Using the desk, reading a page, and running a server of your own.</Title>
      <Prose parts={[
        { id: "try", title: "Read an address without an account", body: <p>Paste a token or wallet address into the field on the <Link href="/#read">first page</Link>. The server reads the last {LIMITS.firstHours} hours and shows each step. The result stays in memory for ten minutes and is not kept for you, but you can save it as a file.</p> },
        { id: "desk", title: "Set up your desk", body: <ul><li>Open <Link href="/app">the desk</Link>, connect your wallet, then sign the text it shows. It is not a transaction.</li><li>Add up to {LIMITS.tasks} tokens or wallets of {CHAIN.name}.</li><li>Choose the hour, check the time zone, pick a ceiling, save. The desk then shows when the next page starts.</li><li>Allow browser notes if you want one when a page is ready. On an iPhone the site has to be on the home screen for that.</li></ul> },
        { id: "page", title: "Read a page", body: <><p>Changed lines come first. Lines that stayed the same and lines that could not be read are one tap away. &quot;How it was read&quot; tells you the source of a figure and its block.</p><p>The log lists every step, its chain questions and its cost. Tasks that did not fit are named together with the reason.</p></> },
        { id: "check", title: "Check a page yourself", body: <><p>Save a report as a file and get the <a href="/verify-report.mjs" download>checking script</a>. Node.js 20 or newer is enough to run it.</p><pre tabIndex={0}><code>{"node verify-report.mjs report.json\nnode verify-report.mjs report.json <node address> <node with old states>"}</code></pre><p>It shares no code with this site. What it covers is on the <Link href="/evidence">evidence page</Link>.</p></> },
        { id: "own", title: "Run your own", body: <>{hasGithub ? <p>The source is on <a href={BRAND.github}>GitHub</a> under the MIT license.</p> : <p>The source will be public under the MIT license. The link appears here once it is out.</p>}<pre tabIndex={0}><code>{"npm install\nnpm run build\nnpm start"}</code></pre><p>The server listens on port 7840. It starts without any setting. These variables switch parts on:</p><table className="table fold"><thead><tr><th>Name</th><th>What it does</th></tr></thead><tbody>{ENV.map(([k, v]) => <tr key={k}><td><code>{k}</code></td><td>{v}</td></tr>)}</tbody></table></> },
        { id: "remove", title: "Leave", body: <p>&quot;Delete everything&quot; on your desk removes the list, all pages, the values kept for the next night and your browsers, and ends the sign-in on every device. If a night is running, it stops and removes what it wrote. Counters of money for the whole service stay until they run out; they name nobody.</p> },
      ]} />
    </>
  );
}
