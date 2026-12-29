import { BRAND, INDEPENDENT, NO_ADVICE } from "@/config/brand";
import { MODEL } from "@/config/limits";
import { meta, Prose, Title } from "@/components/site/Page";

export const metadata = meta("/terms", "Terms", "The rules for using NOCTASK.");
export default function Page() {
  return (
    <>
      <Title icon="page" tone="violet" title="Terms">Short rules for using this site.</Title>
      <Prose parts={[
        { id: "is", title: "What this is", body: <p>{BRAND.name} reads public records of Robinhood Chain and arranges them on a page. {INDEPENDENT}</p> },
        { id: "advice", title: "No advice", body: <p>{NO_ADVICE} A line that says something did not change does not mean that nothing can happen. Decide for yourself, and check what matters to you.</p> },
        { id: "errors", title: "Errors and gaps", body: <><p>Nodes fail, contracts lie about their own balances, and software has faults. A page can be late, incomplete or wrong. The service is offered as it is, without a promise that it is available, and can be changed or ended.</p><p>The choice of lines for the top is made by a model of {MODEL.provider}, asked through {MODEL.router}. Both are companies of their own with their own rules, and neither is a partner of {BRAND.name}. When one of them does not answer, a page has no summary.</p></> },
        { id: "fair", title: "Fair use", body: <p>Do not try to get around the limits, to load the public nodes through this site, or to use it against the law where you live.</p> },
        { id: "money", title: "Money", body: <p>Using the desk costs nothing at present. We take no deposits. {BRAND.symbol} gives no right to income, to a vote or to a service.</p> },
        { id: "code", title: "Code", body: <p>The code is under the MIT license. Names and logos of others belong to their owners.</p> },
      ]} />
    </>
  );
}
