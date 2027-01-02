# NOCTASK

NOCTASK is for people who follow a few tokens or wallets on Robinhood Chain and start every morning by asking the same questions again. Did the owner change, did somebody move a large amount, is the pool still as deep? You make a list, choose an hour and a spending cap, and find one page the next morning that says what changed, with a block and a link behind every line.

Set it. Sleep. Read it. The night shift for your crypto research.

## Read this before anything else

This repository is the working code behind https://noctask.xyz.

- **Runs today.** Readings of any token or wallet without an account; a watchlist of up to five addresses with an hour, a time zone and a cap; one page per night; an inbox; a log and a bill; a button that deletes everything.
- **Figures come from code.** Every line is computed from public records of Robinhood Chain. A language model may only choose up to three finished lines for the top of the page. It answers with their names; no text of it is shown.
- **"The same" is a claim too.** It is written only when every question behind the line was answered. Otherwise the line says "Not read".
- **Read only.** Nothing here can send a transaction or hold funds. The only signature is the sign-in text. There is no contract in this repository.
- **Needs an operator.** Accounts need a store, the choice of lines needs an API key, browser notes need a key pair. Without them the site says "not configured" and readings still work.
- **Not built.** Topics from X, errands in your own words, alarms during the night, payment in USDG, several agents, templates and an API are planned.
- **Not claimed.** A page can be late, incomplete or wrong, and it is no financial advice. $NOCTASK has no promised value. The project is independent and not connected to Robinhood Markets.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages and API routes (Next.js App Router). |
| `src/components/` | Interface components: home page, desk, report lines, wallet dialog. |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `limits.ts` (every limit and the model price), `checks.ts` (the list of checks). |
| `src/lib/chain/` | Reads from the chain. Only the questions on its list can be asked. |
| `src/lib/night/` | Lines, the choice for the top, spending limit, clock, and the night itself. |
| `src/lib/server/` | Store, session, readings without an account, the minute clock. |
| `src/scene/` | The dot pictures, drawn by code. |
| `testing/` | A made-up chain, a stand-in for the model, and a server with everything a browser test needs. |
| `public/` | Icons, wallet logos, the service worker and `verify-report.mjs`. |
| `scripts/` | Start script, icon maker, and a local relay for networks that block the public node. |

## Run the tests

Node.js 20 or newer.

```
npm install
npm run typecheck
npm run lint
npm test
```

### What was checked for this snapshot

28 December 2026 (UTC), Node.js 25:

- `npm run typecheck` and `npm run lint`: no findings. `npm test`: 106 passed, 0 failed.
- `npm run build`: finished, 21 of 21 static pages generated. The same build was made from this copy after a fresh `npm install`.
- Browser test of that build against the made-up chain, the model stand-in and a stand-in for the store: 66 checks passed, 0 failed.
- Real chain: reports on GLD, SGOV, four awkward tokens and two wallets were worked out again by `public/verify-report.mjs` without a difference.
- Time, limit 120 seconds: twelve GLD readings in a row took 28 to 39 seconds; four with two visitors reading beside them took 34 to 49, and those visitors 72 to 98. Earlier the same day one took 94 seconds, one was stopped unfinished after 100, and one took 52 and could not read the price.
- 29 December 2026, after the model request was moved to OpenRouter: typecheck, lint, tests (107 passed), build and browser test (66 checks) were repeated without a failure. The chain readings above and the build from a fresh copy were not repeated.
- **Not run:** the Docker image (never built), the real model through OpenRouter, real push services, the production store, real wallets on phones, and many nights in a row. The browser runner itself is not part of this repository.

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:7840. Without any setting you can read addresses and see the example. The desk, summaries and notes show "not configured" until their variables are set; see "Deploy your own".

## Check a report

Save a report on the site with "Save as file", then:

```
node public/verify-report.mjs report.json
```

The script shares no code with the site. It asks the chain again and works out supply, large moves, holders, trades, price and pool size (v2 and v3 pools), and the balances and open approvals of a wallet. It does not cover the money inside v4 pools, dollar values, owner and code, or collectibles.

## Contracts

There are none. NOCTASK reads the chain and writes nothing to it.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Robinhood Chain |
| Chain ID | 4663 |
| Currency | ETH |
| RPC | https://rpc.mainnet.chain.robinhood.com |
| Explorer | https://robinhoodchain.blockscout.com |

The site offers to add it when you connect.

## Data sources and limits

- **Chain.** The public node of Robinhood Chain, and a public node of dRPC for old states. The Uniswap v2, v3 or v4 pool with the most real ETH or USDG gives the price; pools that disagree give none. The Chainlink ETH/USD feed gives dollar values.
- **Approvals.** Those of the tokens and of Permit2 given in the window, with what is still open. Older ones, one-time Permit2 transfers and ERC-1155 collections are not covered.
- **Model.** `openai/gpt-6-luna` through the Responses API of OpenRouter, without tools. OpenRouter passes the request to OpenAI and may use no other provider, so both companies receive the changed lines of a report. The IP of a visitor, the list and the wallet of the sign-in are not sent; a line can still name an address that took part in a move. The highest possible price is held before a request; an unknown price counts in full. Shared limits: 0.50 USD a day and 15 USD a month.
- **Not read.** A question without an answer becomes a line marked "Not read", never a zero.
- **Large tokens.** More than 20,000 transfers in one window: moves, supply and holders are left out, and the page says so.
- **Kept.** Pages for 14 nights, the list until it is deleted or nobody opens the desk for 30 days. Readings without an account stay in memory for ten minutes.

## Token

$NOCTASK is the NOCTASK token on Robinhood Chain. Its only contract address is `0x57d9f4d746bfa3f030c4ec5bb232f80591602d36`, and it is also on https://noctask.xyz/token. It has no promised value. The site works without it; lower prices, more slots and an earlier place in the queue are a concept and are not built.

## Deploy your own

The `Dockerfile` describes an image that listens on port 7840. It has not been built yet, so try it before you rely on it. Any host for Node.js or Docker will do, as long as the process keeps running, because the night clock lives inside it.

| Variable | What it is for | Format |
|---|---|---|
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Accounts, nights, summaries, shared limits (Redis over REST) | https URL and its token |
| `OPENROUTER_API_KEY` | Choice of lines for the top | Key from OpenRouter, starts with `sk-or-v1-`; give it a credit limit of its own |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Browser notes | Pair from `npx web-push generate-vapid-keys`; https or mailto address |
| `TRUST_PROXY_HEADERS`, `CLIENT_IP_HEADER` | Rate limits behind a proxy. Without them all visitors count as one, also for the 5 new accounts a day from one network | `1` and the header name |
| `ROBINHOOD_RPC_URL`, `ROBINHOOD_ARCHIVE_URL` | Your own nodes; the second keeps old states | https URL |
| `NOCTASK_NIGHTS` | Stops the night clock on this server | `off` |
| `STORE_KEY_PREFIX` | Prefix of every key | Text |

All of them are optional. After a deploy, `/api/health` answers with 200 and `/status` shows which parts are on. Sign-in accepts only the domain in `src/config/brand.ts` and localhost, so change it there first.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. Sign-in, access to pages, the spending limit and the API routes are in scope; wallets, nodes, explorers and the model provider are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). The Geist fonts are shipped under the SIL Open Font License (`src/fonts/OFL-geist.txt`). Wallet logos belong to their projects and only identify the wallet. The NOCTASK name, logo and artwork belong to the project and are not licensed for reuse as a brand.
