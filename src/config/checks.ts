/* Every line a report can hold, what is asked of the chain for it, and what it is compared with. The code is in src/lib/night/token.ts and wallet.ts. */
export type Tone = "lime" | "violet" | "pink" | "teal" | "orange" | "blue";
export type Check = { id: string; name: string; kind: "token" | "wallet"; group: "Market" | "Holders" | "Contract" | "Wallet"; tone: Tone; line: string; reads: string; against: string; limit: string };

const T = "token" as const;
const W = "wallet" as const;
export const CHECKS: Check[] = [
  { id: "price", name: "Price", kind: T, group: "Market", tone: "violet", line: "price", reads: "State of the pools", against: "The same pool at the first block", limit: "Uniswap, ETH or USDG, real money inside" },
  { id: "trades", name: "Trades", kind: T, group: "Market", tone: "violet", line: "trading", reads: "Swap events", against: "Added up per transaction", limit: "Pool with the most money only" },
  { id: "flow", name: "Net flow", kind: T, group: "Market", tone: "violet", line: "trading", reads: "Swap events", against: "Tokens in minus tokens out", limit: "Round trips are listed apart" },
  { id: "depth", name: "Pool size", kind: T, group: "Market", tone: "violet", line: "liquidity", reads: "Balance or positions", against: "The start, and all in between", limit: "Waiting fees are not counted" },
  { id: "supply", name: "Supply", kind: T, group: "Holders", tone: "teal", line: "supply", reads: "Transfer events, totalSupply()", against: "Supply at the start", limit: "Up to 20,000 transfers a night" },
  { id: "large", name: "Largest moves", kind: T, group: "Holders", tone: "teal", line: "large", reads: "Transfer events", against: "Top three, one per transaction", limit: "Names are never guessed" },
  { id: "joined", name: "Joined and left", kind: T, group: "Holders", tone: "teal", line: "holders", reads: "Balances of moved wallets", against: "Their balance at the start", limit: "Up to 3,000 addresses, contracts too" },
  { id: "owner", name: "Owner", kind: T, group: "Contract", tone: "orange", line: "contract", reads: "owner()", against: "Owner at the start", limit: "Other roles are not listed" },
  { id: "code", name: "Code", kind: T, group: "Contract", tone: "orange", line: "contract", reads: "Contract code, hashed", against: "Hash at the start", limit: "Says that it changed, not why" },
  { id: "upgrade", name: "Upgrade target", kind: T, group: "Contract", tone: "orange", line: "contract", reads: "Proxy and beacon slots", against: "Slots at the start", limit: "Standard slots (ERC-1967)" },
  { id: "pause", name: "Pause switch", kind: T, group: "Contract", tone: "orange", line: "contract", reads: "paused()", against: "Switch at the start", limit: "Only if the contract has one" },
  { id: "eth", name: "ETH balance", kind: W, group: "Wallet", tone: "pink", line: "eth", reads: "Balance at two blocks", against: "Balance at the start", limit: "Gas is part of the difference" },
  { id: "sent", name: "Sent transactions", kind: W, group: "Wallet", tone: "pink", line: "sent", reads: "Transaction count", against: "Count at the start", limit: "Only what this wallet sent" },
  { id: "tokens", name: "Token balances", kind: W, group: "Wallet", tone: "pink", line: "received", reads: "Balances of moved tokens", against: "Their balance at the start", limit: "Unknown names stand in quotes" },
  { id: "approvals", name: "Approvals", kind: W, group: "Wallet", tone: "pink", line: "approvals", reads: "Token and Permit2 approvals", against: "Given during the window", limit: "No older ones, no one-time permits" },
  { id: "items", name: "Collectibles", kind: W, group: "Wallet", tone: "pink", line: "items", reads: "ERC-721 transfer events", against: "Seen during the window", limit: "ERC-1155 is not read" },
];
