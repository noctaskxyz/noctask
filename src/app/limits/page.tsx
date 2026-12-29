import Link from "next/link";
import { LIMITS, MODEL, usd, WORST_SUMMARY } from "@/config/limits";
import { Hero, meta, Out, Prose } from "@/components/site/Page";

export const metadata = meta("/limits", "Limits", "Every limit of NOCTASK in one place: spending caps, tasks, chain questions and how long pages are kept.");
const n = (v: number) => v.toLocaleString("en-US");
const Table = ({ rows }: { rows: [string, string][] }) => <table className="table"><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody></table>;
export default function Page() {
  return (
    <>
      <Hero scene="meter" icon="meter" label="Limits" aside="nobody pays yet" title={<>Free for now, with <span style={{ color: "var(--teal)" }}>a lid on everything</span></>} buttons={<Link className="btn btn-lime" href="/app">Open the desk</Link>}>The page below is printed from the same numbers the server obeys, so the text cannot promise more than the code allows.</Hero>
      <Prose parts={[
        { id: "money", title: "Money", body: <><Table rows={[["One night of one user", LIMITS.nightChoices.map((c) => usd(c, 3)).join(", ") + ", your choice"], ["Everybody together, per day", usd(LIMITS.dayNano, 2)], ["Everybody together, per month", usd(LIMITS.monthNano, 2)], ["The example on the first page, per day", usd(LIMITS.exampleDayNano, 2)], ["Held for a summary of full length", usd(WORST_SUMMARY, 5)]]} /><p>Days and months of the shared limits follow UTC. When a limit is reached, summaries stop and lines from the chain go on.</p><p>A page by hand has a ceiling of its own, of the same height as the one for the night. A day with both can therefore cost up to twice your ceiling.</p></> },
        { id: "model", title: "Which model, at what price", body: <><p>{MODEL.name} by {MODEL.provider}, asked through {MODEL.router}: {usd(MODEL.inputUsd * 1e9, 3)} in and {usd(MODEL.outputUsd * 1e9, 2)} out for a million tokens, from the <Out href={MODEL.source}>price page of {MODEL.router}</Out> on {MODEL.priceDate}. For input the highest rate for a request of this size is used. The request carries both prices as a ceiling, so {MODEL.router} is told to refuse it when they rise.</p><p>A request may hold {n(MODEL.maxInputBytes)} bytes and an answer {n(MODEL.maxOutputTokens)} tokens. The hold counts one token per byte, which is more than a text can need.</p></> },
        { id: "work", title: "Work", body: <Table rows={[["Addresses on a list", String(LIMITS.tasks)], ["Accounts in this first stage", String(LIMITS.accounts)], ["New accounts from one network", `${LIMITS.newAccounts} a day`], ["Readings without an account at once", `${LIMITS.readings}, one per network`], ["Chain questions of all visitors together", `${LIMITS.visitorPace.alone} a second, ${LIMITS.visitorPace.shared} while nights are at work`], ["Chain questions in a night", n(LIMITS.nightReads)], ["Chain questions without an account", n(LIMITS.readingReads)], ["Page by hand", `1 in ${LIMITS.byHandHours} hours`], ["Longest time covered", `${LIMITS.maxHours} hours`], ["Transfers of a token per page", n(LIMITS.transfers)], ["Wallets compared per token", n(LIMITS.wallets)]]} /> },
        { id: "kept", title: "How long things stay", body: <Table rows={[["Pages", `${LIMITS.keepNights} nights`], ["Sign-in", "7 days"], ["Your list", `until you delete it, or nobody opens the desk for ${LIMITS.idleDays} days`], ["A reading without an account", "10 minutes in memory"], ["The example on the first page", "replaced hourly when somebody looks, 24 hours at most"]]} /> },
        { id: "later", title: "Paying, later", body: <p>Paying with USDG is planned and not built. There is no deposit address. If someone gives you one, it is not ours.</p> },
      ]} />
    </>
  );
}
