// Single place to change the project's identity. Everything on the site reads from here.
// To publish the token address, replace the value of CA. Anything that is not 0x + 40 hex reads as "not launched".

const CA: string = "0x57d9f4d746bfa3f030c4ec5bb232f80591602d36";

/** True once the domain serves this site. While false, every page asks search engines not to index it. */
export const DOMAIN_LIVE = true;

export const isAddress = (v: string): v is `0x${string}` => /^0x[0-9a-fA-F]{40}$/.test(v);

const TICKER = "NOCTASK";
const DOMAIN = "noctask.xyz";
/** An empty handle hides every X link. */
const X_HANDLE: string = "noctaskxyz";

export const BRAND = {
  name: "NOCTASK",
  slug: "noctask",
  ticker: TICKER,
  symbol: `$${TICKER}`,
  domain: DOMAIN,
  url: `https://${DOMAIN}`,
  tagline: "The night shift for your crypto research.",
  slogan: "Set it. Sleep. Read it.",
  description: "Pick tokens and wallets on Robinhood Chain, set an hour and a spending cap, and wake up to one page about what changed overnight. Every line links to the chain.",
  x: X_HANDLE ? `https://x.com/${X_HANDLE}` : "",
  xHandle: X_HANDLE ? `@${X_HANDLE}` : "",
  hasX: X_HANDLE.length > 0,
  /** Public source repository. Empty hides every link to it. */
  github: "https://github.com/noctaskxyz/noctask" as string,
  ca: CA,
} as const;

export const TOKEN_LIVE = isAddress(BRAND.ca);
export const hasGithub = /^https:\/\/github\.com\/[^/]+\/[^/]+/.test(BRAND.github);

/** Said in the footer, the terms, llms.txt and the README. */
export const INDEPENDENT = "Independent project, not connected to Robinhood Markets or to any token it reads.";
export const NO_ADVICE = "Reports describe the past. They are not financial advice.";

export const CHAIN = {
  id: 4663,
  name: "Robinhood Chain",
  nativeSymbol: "ETH",
  decimals: 18,
  publicRpc: "https://rpc.mainnet.chain.robinhood.com",
  explorer: "https://robinhoodchain.blockscout.com",
} as const;

export const explorer = {
  address: (a: string) => `${CHAIN.explorer}/address/${a}`,
  token: (a: string) => `${CHAIN.explorer}/token/${a}`,
  tx: (h: string) => `${CHAIN.explorer}/tx/${h}`,
  block: (n: number) => `${CHAIN.explorer}/block/${n}`,
};
export const shortAddress = (a: string, head = 6, tail = 4) => (a.length <= head + tail + 1 ? a : `${a.slice(0, head)}…${a.slice(-tail)}`);
export const addChainParams = () => ({
  chainId: `0x${CHAIN.id.toString(16)}`,
  chainName: CHAIN.name,
  nativeCurrency: { name: "Ether", symbol: CHAIN.nativeSymbol, decimals: CHAIN.decimals },
  rpcUrls: [CHAIN.publicRpc],
  blockExplorerUrls: [CHAIN.explorer],
});
