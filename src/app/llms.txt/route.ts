import { BRAND, CHAIN, INDEPENDENT, NO_ADVICE, TOKEN_LIVE } from "@/config/brand";
import { CHECKS } from "@/config/checks";
import { FAQ } from "@/config/faq";
import { ROUTES } from "@/config/nav";
import { PLAN } from "@/config/plan";
export const dynamic = "force-static";
export const GET = () =>
  new Response(`# ${BRAND.name}

> ${BRAND.description}

${INDEPENDENT} ${NO_ADVICE}
Network: ${CHAIN.name}, chain id ${CHAIN.id}. Token: ${BRAND.symbol}, ${TOKEN_LIVE ? BRAND.ca : "not launched, no address exists"}. The site does not need the token.

## Works today
${PLAN.filter((p) => p.now === "live").map((p) => `- ${p.name}: ${p.about}`).join("\n")}

## Planned, not built
${PLAN.filter((p) => p.now === "planned").map((p) => `- ${p.name}`).join("\n")}

## Checks
${CHECKS.map((c) => `- ${c.name} (${c.kind}): ${c.reads}; set against: ${c.against}; boundary: ${c.limit}`).join("\n")}

## Questions
${FAQ.map(([q, a]) => `### ${q}\n${a}`).join("\n\n")}

## Pages
${ROUTES.map((r) => `- ${BRAND.url}${r === "/" ? "" : r}`).join("\n")}
`, { headers: { "content-type": "text/plain; charset=utf-8" } });
