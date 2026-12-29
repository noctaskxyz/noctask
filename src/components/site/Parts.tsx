import Link from "next/link";
import type { Tone } from "@/config/checks";
import { Dots } from "@/components/site/Dots";
import { Icon, type IconName } from "@/components/site/Icon";

/** The thin stepped line between two sections. */
export function Divider({ shape, tone = "violet" }: { shape: "left" | "right" | "hat" | "cup"; tone?: Tone }) {
  const down = (key: string) => <Step key={key} d="M0 .5h4c12 0 14 45 28 45h14" from={[4, 0.5]} to={[42, 45.5]} />;
  const up = (key: string) => <Step key={key} d="M0 45.5h4c14 0 16-45 28-45h14" from={[42, 0.5]} to={[4, 45.5]} />;
  const flat = (at: "hi" | "lo", grow: number) => <i key={`${at}${grow}`} className={`rule-${at}`} style={{ flexGrow: grow }} />;
  const row = { left: [flat("hi", 8), down("a"), flat("lo", 89)], right: [flat("hi", 89), down("a"), flat("lo", 8)], hat: [flat("lo", 8), up("a"), flat("hi", 81), down("b"), flat("lo", 7.9)], cup: [flat("hi", 8), down("a"), flat("lo", 81), up("b"), flat("hi", 7.9)] }[shape];
  return <div className={`rule tone-${tone}`} aria-hidden="true">{row}</div>;
}
const Step = ({ d, from, to }: { d: string; from: number[]; to: number[] }) => (
  <svg width="46" height="46" viewBox="0 0 46 46" fill="none">
    <path d={d} stroke="currentColor" />
    <circle cx={from[0]} cy={from[1] < 1 ? 2 : from[1] - 2} r="2" className="rule-dim" />
    <circle cx={to[0]} cy={to[1] < 1 ? 2 : to[1] - 2} r="2.2" className="rule-lit" />
  </svg>
);

const MIST = { violet: "mistViolet", orange: "mistOrange", blue: "mistBlue", pink: "mistPink", teal: "mistTeal", lime: "mistTeal" } as const;
export function Head({ icon, label, aside, tone, title, children, side = false }: { icon: IconName; label: string; aside?: string; tone: Tone; title: React.ReactNode; children?: React.ReactNode; side?: boolean }) {
  return (
    <div className={`head rv tone-${tone}${side ? " head-side" : ""}`}>
      <Dots scene={MIST[tone]} className="head-mist" glow={false} pitch={5} />
      <p className="eyebrow"><Icon name={icon} size={14} /><b>{label}</b>{aside ? <span>{aside}</span> : null}</p>
      <h2 className="display">{title}</h2>
      {children ? <p className="lead">{children}</p> : null}
    </div>
  );
}
export const Chip = ({ children, tone, dot, mono }: { children: React.ReactNode; tone?: Tone; dot?: boolean; mono?: boolean }) => <span className={`chip${tone ? ` tone-${tone} chip-tone` : ""}${mono ? " mono" : ""}`}>{dot ? <i className="sq" /> : null}{children}</span>;
export const Under = ({ href, children }: { href: string; children: React.ReactNode }) =>
  href.startsWith("http") ? <a className="under" href={href} target="_blank" rel="noreferrer">{children} <Icon name="out" size={12} /></a> : <Link className="under" href={href}>{children}</Link>;
export const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="row"><dt>{k}</dt><dd>{children}</dd></div>;
export const State = ({ now }: { now: "live" | "next" | "planned" | "concept" }) => <span className={`chip state state-${now}`}><i className="sq" />{{ live: "Works", next: "Next", planned: "Planned", concept: "Concept" }[now]}</span>;
