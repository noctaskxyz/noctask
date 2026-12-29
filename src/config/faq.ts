import { BRAND, TOKEN_LIVE } from "@/config/brand";
import { LIMITS, MODEL, usd } from "@/config/limits";
/* Answers on the home page; llms.txt uses the same ones. */
export const FAQ: [string, string][] = [
  ["Can it touch my money?", "No. There is no code here that asks a wallet for a transaction. If you want a watchlist you sign one text that proves the wallet is yours. That text moves nothing and allows nothing."],
  ["How do I know a figure is right?", "Each line names its block and links to the explorer. You can also save a report as a file and run our checking script, which asks the chain again and compares every figure it knows how to recompute. The evidence page lists what it leaves out."],
  ["What does the model do, then?", `It picks up to three finished lines for the top of the page and puts them in order. It answers with the names of those lines and nothing else, so no word on the page is written by it. The choice can be a poor one; all lines stand right below. The model is ${MODEL.name} by ${MODEL.provider}, asked through ${MODEL.router}, so both companies receive the changed lines of a report.`],
  ["What if the money runs out during a night?", `The model is not asked any more, and you are told which summary is missing. Lines from the chain are free and still arrive. The whole service stops at ${usd(LIMITS.monthNano, 0)} a month.`],
  ["What do I pay?", "Nothing at the moment. The caps protect the service and show how a paid version would behave. Paying in USDG is planned."],
  ["What if my hour is missed?", `The server looks for due nights every minute. After an outage it catches up within ${LIMITS.graceHours} hours. If it takes longer, the next page covers the time in between, up to ${LIMITS.maxHours} hours back. After you save, the desk shows when the next page starts.`],
  ["Who can read my list?", "Your pages open only for the wallet that signed in. The operator of the server could look into its store, as with any website. One button on your desk deletes the list, all pages and every open sign-in."],
  [`Is ${BRAND.symbol} needed?`, TOKEN_LIVE ? "No. Everything on this site works without it. Features for the token are a concept and are not built." : "No. It has not launched, and everything on this site works without it. Any address offered under this name today is not ours."],
];
