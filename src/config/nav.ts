import type { Tone } from "@/config/checks";
import type { IconName } from "@/components/site/Icon";
import type { SceneName } from "@/scene/scenes";

/* The menu, the footer columns and the sitemap read from here. */
export type Item = { href: string; name: string; about: string; icon: IconName; tone: Tone };
export type Group = { name: string; cards: { href: string; name: string; about: string; scene: SceneName }[]; items: Item[]; foot: { text: string; href: string; name: string } };

export const GROUPS: Group[] = [
  {
    name: "Night desk",
    cards: [
      { href: "/app", name: "Your desk", about: "Watchlist, hour, cap and reports", scene: "clock" },
      { href: "/#example", name: "Example page", about: "A gold token, read from the chain now", scene: "book" },
    ],
    items: [
      { href: "/#checks", name: "Checks", about: "Every line a report can hold", icon: "list", tone: "orange" },
      { href: "/#cap", name: "Spending cap", about: "Pick what a night may cost", icon: "meter", tone: "blue" },
      { href: "/#stage-two", name: "Second stage", about: "Planned, not built", icon: "bell", tone: "pink" },
    ],
    foot: { text: "Readings work without a wallet.", href: "/#read", name: "Read an address" },
  },
  {
    name: "Workings",
    cards: [
      { href: "/how", name: "One night, hour by hour", about: "From your setting to your page", scene: "belt" },
      { href: "/method", name: "Reading method", about: "What is asked and compared", scene: "scan" },
    ],
    items: [
      { href: "/docs", name: "Guide", about: "Use the desk, or run your own", icon: "book", tone: "teal" },
      { href: "/status", name: "Service state", about: "Chain, store, model, money spent", icon: "chart", tone: "lime" },
      { href: "/evidence", name: "Evidence", about: "What was tried, and what was not", icon: "check", tone: "violet" },
    ],
    foot: { text: "Any saved report can be checked by a script.", href: "/evidence", name: "See the script" },
  },
  {
    name: "Background",
    cards: [
      { href: "/about", name: "Why it exists", about: "One page instead of forty tabs", scene: "desk" },
      { href: "/plan", name: "Stages", about: "What works and what is planned", scene: "builders" },
    ],
    items: [
      { href: "/changelog", name: "Changes", about: "What was added, by date", icon: "change", tone: "orange" },
      { href: "/privacy", name: "Privacy", about: "What stays here, and deleting it", icon: "eye", tone: "blue" },
      { href: "/terms", name: "Terms", about: "Rules of use", icon: "page", tone: "violet" },
    ],
    foot: { text: "Independent. Not connected to Robinhood Markets.", href: "/about", name: "Who runs it" },
  },
];
export const PLAIN = [{ href: "/limits", name: "Limits" }, { href: "/token", name: "Token" }];
export const ROUTES = ["/", "/app", "/how", "/method", "/limits", "/docs", "/status", "/evidence", "/plan", "/token", "/changelog", "/about", "/privacy", "/terms"];
