import type { Tone } from "@/config/checks";
/* What works and what does not exist yet. The home page and /plan read from here. */
export const PLAN: { name: string; about: string; now: "live" | "planned"; tone: Tone; stage: 1 | 2 | 3 }[] = [
  { name: "Reading any token or wallet, without an account", about: "One address, one day back, on Robinhood Chain.", now: "live", tone: "lime", stage: 1 },
  { name: "Watchlist, night hour and time zone", about: "Up to five tokens or wallets for each signed-in wallet.", now: "live", tone: "violet", stage: 1 },
  { name: "Spending cap that stops the model", about: "The highest price is held before a summary is ordered.", now: "live", tone: "blue", stage: 1 },
  { name: "Morning page with sources, log and bill", about: "Lines written by code, each with a block and links.", now: "live", tone: "teal", stage: 1 },
  { name: "Inbox and browser notification", about: "The inbox needs nothing. Notifications need a browser that supports them and keys on the server.", now: "live", tone: "pink", stage: 1 },
  { name: "Topics from X, summed up", about: "The posts have to be paid for one by one, so this waits for a budget.", now: "planned", tone: "orange", stage: 2 },
  { name: "Errands you describe yourself", about: "A question of your own, inside the same cap.", now: "planned", tone: "violet", stage: 2 },
  { name: "Alarm for urgent changes", about: "A browser note during the night when something you marked happens.", now: "planned", tone: "pink", stage: 2 },
  { name: "Credits paid in USDG", about: "Today nobody pays anything.", now: "planned", tone: "blue", stage: 2 },
  { name: "Several agents on one task, shared templates, an API", about: "Only after the first two stages hold up.", now: "planned", tone: "teal", stage: 3 },
];
