"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { GROUPS, PLAIN } from "@/config/nav";
import { Dots } from "@/components/site/Dots";
import { Icon } from "@/components/site/Icon";
import { Brand } from "@/components/site/Mark";
import { NavWallet } from "@/components/wallet/WalletButton";

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState<number | null>(null);
  const [phone, setPhone] = useState(false);
  const root = useRef<HTMLElement>(null);
  const leave = useRef(0);
  const shut = () => (setOpen(null), setPhone(false));

  useEffect(() => {
    const out = (e: PointerEvent) => !root.current?.contains(e.target as Node) && shut();
    const key = (e: KeyboardEvent) => e.key === "Escape" && shut();
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("no-scroll", phone);
    return () => document.documentElement.classList.remove("no-scroll");
  }, [phone]);

  const mouse = (i: number | null) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(leave.current);
    if (i === null) leave.current = window.setTimeout(() => setOpen(null), 180);
    else setOpen(i);
  };
  return (
    <header className="top" ref={root}>
      <div className="bar">
        <Link href="/" className="bar-brand" aria-label="NOCTASK, first page" onClick={shut}><Brand /></Link>
        <nav className="bar-nav" aria-label="Main" onPointerLeave={mouse(null)}>
          {GROUPS.map((g, i) => (
            <div key={g.name} className="menu" onPointerEnter={mouse(i)}>
              <button type="button" aria-expanded={open === i} aria-controls={`menu-${i}`} onClick={(e) => setOpen(open === i && (e.nativeEvent as PointerEvent).pointerType !== "mouse" ? null : i)}>{g.name}<Icon name="caret" size={13} /></button>
              <div id={`menu-${i}`} className="menu-panel" data-open={open === i || undefined} inert={open !== i}>
                <div className="menu-cards">
                  {g.cards.map((c) => (
                    <Link key={c.href} href={c.href} onClick={shut} className="menu-card" data-stage="">
                      {open === i ? <Dots scene={c.scene} pitch={3} glow={false} /> : null}
                      <b>{c.name}</b><span>{c.about}</span>
                    </Link>
                  ))}
                </div>
                <ul>
                  {g.items.map((x) => <li key={x.href}><Link href={x.href} onClick={shut}><i className={`tile tone-${x.tone}`}><Icon name={x.icon} /></i><span><b>{x.name}</b>{x.about}</span></Link></li>)}
                </ul>
                <p className="menu-foot"><span>{g.foot.text}</span><Link href={g.foot.href} onClick={shut}>{g.foot.name}<Icon name="arrow" size={13} /></Link></p>
              </div>
            </div>
          ))}
          {PLAIN.map((p) => <Link key={p.href} href={p.href} aria-current={path === p.href ? "page" : undefined} onPointerEnter={mouse(null)}>{p.name}</Link>)}
        </nav>
        <div className="bar-end">
          <div className="bar-wallet"><NavWallet /></div>
          <Link href="/app" className="btn btn-lime bar-app" onClick={shut}><Icon name="clock" />Open the desk</Link>
          <button type="button" className="btn btn-dark bar-more" aria-expanded={phone} aria-controls="phone-menu" aria-label={phone ? "Close the menu" : "Open the menu"} onClick={() => setPhone(!phone)}><Icon name={phone ? "close" : "menu"} /></button>
        </div>
      </div>
      <div id="phone-menu" className="phone" hidden={!phone}>
        {GROUPS.map((g) => (
          <details key={g.name}>
            <summary>{g.name}<Icon name="caret" /></summary>
            {[...g.cards, ...g.items].map((x) => <Link key={x.href} href={x.href} onClick={shut}><b>{x.name}</b>{x.about}</Link>)}
          </details>
        ))}
        {PLAIN.map((p) => <Link key={p.href} href={p.href} className="phone-plain" onClick={shut}>{p.name}</Link>)}
        <div className="phone-end"><NavWallet /></div>
      </div>
    </header>
  );
}
