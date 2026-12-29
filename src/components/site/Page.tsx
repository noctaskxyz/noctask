import { ASSETS } from "@/config/assets";
import type { Metadata } from "next";
import type { Tone } from "@/config/checks";
import { Dots } from "@/components/site/Dots";
import { Icon, type IconName } from "@/components/site/Icon";
import type { SceneName } from "@/scene/scenes";

export const meta = (path: string, title: string, description: string): Metadata => ({ title, description, alternates: { canonical: path }, openGraph: { title, description, url: path, images: [ASSETS.share] } });

/** Wide opening with a picture above the title. */
export const Hero = ({ scene, icon, label, aside, title, children, buttons }: { scene: SceneName; icon: IconName; label: string; aside?: string; title: React.ReactNode; children: React.ReactNode; buttons?: React.ReactNode }) => (
  <header className="page-hero" data-stage="">
    <Dots scene={scene} />
    <p className="eyebrow"><Icon name={icon} size={14} /><b>{label}</b>{aside ? <span>{aside}</span> : null}</p>
    <h1>{title}</h1>
    <p className="lead">{children}</p>
    {buttons ? <div className="btns">{buttons}</div> : null}
  </header>
);
/** Small opening for pages that are looked things up on. */
export const Title = ({ icon, tone, title, children, end }: { icon: IconName; tone: Tone; title: string; children: React.ReactNode; end?: React.ReactNode }) => (
  <header className="page-title"><div><i className={`tile tone-${tone}`}><Icon name={icon} size={24} /></i><div style={{ display: "block" }}><h1>{title}</h1><p>{children}</p></div></div>{end}</header>
);
export type Part = { id: string; title: string; body: React.ReactNode };
export const Prose = ({ parts }: { parts: Part[] }) => (
  <div className="prose">
    <nav className="toc" aria-label="On this page"><b>On this page</b>{parts.map((p) => <a key={p.id} href={`#${p.id}`}>{p.title}</a>)}</nav>
    <div>{parts.map((p) => <section key={p.id} id={p.id}><h2>{p.title}</h2>{p.body}</section>)}</div>
  </div>
);
export const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;
