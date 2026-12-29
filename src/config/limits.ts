/*
 * Every limit of the service, in one place. The site prints these numbers from here, so the text cannot drift away from the code.
 * Money is counted in nano-dollars (1 USD = 1,000,000,000) and always as whole numbers.
 */
export const NANO = 1_000_000_000;

/** The one model that picks which finished lines stand at the top. It is asked through a router, which passes the request to the provider. Prices were read from the router's page on the date below. */
export const MODEL = {
  router: "OpenRouter",
  provider: "OpenAI",
  /** Name of the provider in the router's requests. Only this one may answer. */
  providerSlug: "openai",
  id: "openai/gpt-6-luna",
  name: "GPT-6 Luna",
  /** Dollars per million tokens. Input is counted at the cache-write rate, the highest input rate for a request of this size. */
  inputUsd: 0.125,
  outputUsd: 0.5,
  priceDate: "29 December 2026",
  source: "https://openrouter.ai/openai/gpt-6-luna",
  /** Largest request text in bytes. A token is never shorter than one byte, so this is also the most input tokens the text can cost. */
  maxInputBytes: 9_000,
  /** Added to the byte count for the wrapping the router and the provider put around a request. */
  overheadTokens: 600,
  maxOutputTokens: 500,
  timeoutMs: 30_000,
} as const;
export const NANO_PER_INPUT = Math.round((MODEL.inputUsd * NANO) / 1e6);
export const NANO_PER_OUTPUT = Math.round((MODEL.outputUsd * NANO) / 1e6);

export const LIMITS = {
  /** Whole service, all users together. */
  monthNano: 15 * NANO,
  dayNano: 0.5 * NANO,
  /** The public example on the home page, per day. */
  exampleDayNano: 0.02 * NANO,
  /** What a user may allow one night to cost. */
  nightChoices: [0.002 * NANO, 0.005 * NANO, 0.01 * NANO, 0.02 * NANO],
  /** Tasks of one user, and accounts in this first stage. */
  tasks: 5,
  accounts: 200,
  /** New accounts from one network (an IPv4 /24 or an IPv6 /48) in a day. */
  newAccounts: 5,
  /** An account nobody opened for this many days is deleted, so that its place is free again. */
  idleDays: 30,
  /** Readings without an account that run at once, and how many of them one network may have. */
  readings: 4,
  readingsPerNetwork: 1,
  /** Chain requests of all visitors together in a second: alone, while nights or the example ask the same node, and at once after a pause. */
  visitorPace: { alone: 4, shared: 2, burst: 20 },
  /** A page by hand, once in this many hours. */
  byHandHours: 24,
  /** Chain requests one night of one user may use. */
  nightReads: 800,
  /** One reading started by a visitor, or the example. */
  readingReads: 220,
  /** A night never looks back further than this. */
  maxHours: 36,
  firstHours: 24,
  /** A night that could not start within this many hours is skipped; the next one covers it. */
  graceHours: 10,
  keepNights: 14,
  /** Transfers of one token read for one report. */
  transfers: 20_000,
  /** Wallets whose balance is compared. */
  wallets: 3_000,
} as const;

/** Requests a signed-in wallet may make in a minute. Each kind has its own count, and deleting has none, so nothing can hold it back. */
export const PER_MINUTE = { "me-look": 120, "me-save": 20, "me-push": 10, "me-page": 60, "me-run": 6 } as const;

export const usd = (nano: number, digits = 4) => nano === 0 ? "$0" : `$${(nano / NANO).toFixed(digits)}`;
/** Highest price of one summary, with the largest request allowed. */
export const WORST_SUMMARY = (MODEL.maxInputBytes + MODEL.overheadTokens) * NANO_PER_INPUT + MODEL.maxOutputTokens * NANO_PER_OUTPUT;
