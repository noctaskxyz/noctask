import Link from "next/link";
import { CHAIN, explorer } from "@/config/brand";
import { CHECKS } from "@/config/checks";
import { LIMITS } from "@/config/limits";
import { PLACE } from "@/config/places";
import { Hero, meta, Out, Prose } from "@/components/site/Page";

export const metadata = meta("/method", "Reading method", "Every check in a NOCTASK report: what is asked of Robinhood Chain, what it is compared with, and what it leaves out.");
const table = (kind: "token" | "wallet") => (
  <table className="table fold"><thead><tr><th>Check</th><th>Asked</th><th>Set against</th><th>Boundary</th></tr></thead><tbody>{CHECKS.filter((c) => c.kind === kind).map((c) => <tr key={c.id}><td>{c.name}</td><td>{c.reads}</td><td>{c.against}</td><td>{c.limit}</td></tr>)}</tbody></table>
);
export default function Page() {
  return (
    <>
      <Hero scene="scan" icon="search" label="Method" aside="checks and boundaries" title={<>What is asked, and <span style={{ color: "var(--violet)" }}>what is left out</span></>}>A number without its method is a rumour. These are the rules the code follows for every line.</Hero>
      <Prose parts={[
        { id: "tokens", title: "Token checks", body: table("token") },
        { id: "wallets", title: "Wallet checks", body: table("wallet") },
        { id: "start", title: "Values at the start", body: <><p>The public node of the chain forgets old states within minutes. The first values are therefore asked of a node that keeps old states, or, for owner and code, taken from the page of the night before. The line says which.</p><p>For the money in a pool, everything that moved in between is added up as well. If both ways do not meet, the note behind the line says so. If the first value did not come back, nothing is called the same.</p></> },
        { id: "price", title: "Price and trading", body: <><p>Pools of Uniswap v2, v3 and v4 against ETH, WETH or USDG are looked at. The one that holds the most real ETH or USDG speaks for the token, not the one that looks deepest or trades most, because both can be made up for a few cents. It must hold at least 0.05 ETH or 100 USDG. If another pool holds a tenth of that or more and its price is over 5% away, no single price is given.</p><p>Of tokens with very many pools, those with little money near their price are not measured. The note behind the line gives their number. The price at the start is the price of the pool itself at the first block. Prices in ETH are also shown in dollars with the <Out href={explorer.address(PLACE.ethUsd)}>Chainlink ETH/USD feed</Out>.</p><p>Trades are added up per transaction. If the same transaction trades in and out again, that part is listed apart and does not count as trading.</p></> },
        { id: "approvals", title: "Approvals", body: <><p>Approvals given in the window are listed, both those of the tokens themselves and those through Permit2, the contract most exchanges here use. For each one the token or Permit2 is asked how much is still open.</p><p>Not covered: approvals given before the window, one-time Permit2 transfers that were signed but not used, and collections of the ERC-1155 kind. So an empty line is no proof that a wallet is safe.</p></> },
        { id: "names", title: "Names and false events", body: <p>Anybody can make a token with any name, and a token contract can write events about wallets that did nothing. So names other than ETH, WETH, USDG and the two example tokens stand in quotes beside their address, balances are asked of the contract, and a move is only called sent by a wallet if that wallet sent the transaction.</p> },
        { id: "summary", title: "The summary at the top", body: <><p>The model gets the changed lines and answers with the names of up to three of them, in order. The form of the answer allows nothing else. Code then shows those lines word for word, so a wrong answer can choose badly but cannot say anything false.</p><p>Nothing here proves that the choice is a good one. All lines stand below it.</p></> },
        { id: "not", title: "What no page tells you", body: <ul><li>Whether a token is worth holding, or whether its team is honest.</li><li>Who stands behind a wallet.</li><li>What happens on other networks, on exchanges, or on X.</li><li>Tokens with more than {LIMITS.transfers.toLocaleString("en-US")} transfers a night: moves, supply and holders are left out, with a line that tells you.</li><li>Trading in other pools than the main one, or on other exchanges.</li></ul> },
        { id: "source", title: "Where data comes from", body: <><p>{CHAIN.name}, chain id {CHAIN.id}, through its public node and, for old states, a public node of dRPC. An operator can set nodes of their own. Contract addresses come from the chain and are listed in the code.</p><p><Link href="/evidence">See how the figures were tested</Link>.</p></> },
      ]} />
    </>
  );
}
