import { BRAND, CHAIN, TOKEN_LIVE } from "@/config/brand";
export const dynamic = "force-static";
export const GET = () => Response.json({ name: BRAND.name, symbol: BRAND.ticker, chain: CHAIN.name, chainId: CHAIN.id, launched: TOKEN_LIVE, address: TOKEN_LIVE ? BRAND.ca : null, neededForTheSite: false, features: "concept", website: BRAND.url });
