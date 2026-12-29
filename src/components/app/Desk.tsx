"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { isAddress, shortAddress } from "@/config/brand";
import { LIMITS, usd } from "@/config/limits";
import type { Brief, Listed } from "@/lib/night/accounts";
import type { Item } from "@/lib/night/section";
import { Notes } from "@/components/app/Notes";
import { saveFile, SectionView, StepList } from "@/components/report/Lines";
import { Icon } from "@/components/site/Icon";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";

type Settings = { items: Pick<Item, "id" | "kind" | "address" | "label">[]; hour: number; zone: string; cap: number; on: boolean };
export type Me = { address: string; briefs: Listed[]; browsers: number; running: string | null; account: (Settings & { lastNight: string | null }) | null; byHandAt: number | null; next: number | null; uncovered: boolean; server: { summaries: boolean; push: string | null; nights: boolean } };
type View = { state: "loading" } | { state: "out" } | { state: "closed"; why: string } | { state: "in"; me: Me };

export async function call<T>(path: string, method = "GET", body?: unknown): Promise<{ status: number; data: T & { error?: string } }> {
  try {
    const r = await fetch(path, { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
    return { status: r.status, data: await r.json().catch(() => ({ error: "The server gave no readable answer." })) };
  } catch {
    return { status: 0, data: { error: "The server did not answer. Check your connection." } as T & { error?: string } };
  }
}
/** A page by hand is named after the moment it was made, a page of the night after its date in the zone of the account. */
const nightName = (n: string, at: number) => `${new Date(n.endsWith("-now") ? at : `${n.slice(0, 10)}T12:00:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}${n.endsWith("-now") ? ", by hand" : ""}`;
const moment = (t: number) => new Date(t).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const comes = (me: Me) => (me.next ? `The next page starts ${moment(me.next)}, your time.${me.uncovered ? ` One page covers ${LIMITS.maxHours} hours at most, so the hours before that are in no page.` : ""}` : "");

export function Desk() {
  const [view, setView] = useState<View>({ state: "loading" });
  const { address, signText } = useWallet();
  const { open } = useWalletModal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await call<Me>("/api/me");
    setView(r.status === 200 ? { state: "in", me: r.data } : r.status === 401 ? { state: "out" } : { state: "closed", why: r.data.error ?? "The desk is not reachable." });
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the first state of this page comes from the server
  useEffect(() => { void load(); }, [load]);

  const signIn = async () => {
    if (!address) return open();
    setBusy(true);
    setError(null);
    try {
      const c = await call<{ message: string }>("/api/session", "POST", { address });
      if (c.status !== 200) throw new Error(c.data.error);
      const signature = await signText(c.data.message);
      const s = await call("/api/session", "POST", { address, message: c.data.message, signature });
      if (s.status !== 200) throw new Error(s.data.error);
      await load();
    } catch (e) {
      setError((e as Error).message || "Signing in did not work.");
    }
    setBusy(false);
  };
  const signOut = async () => {
    await call("/api/session", "DELETE");
    setView({ state: "out" });
  };

  if (view.state === "in") return <Inside me={view.me} wallet={address} reload={load} set={(me) => setView({ state: "in", me })} signOut={signOut} gone={() => setView({ state: "out" })} />;
  return (
    <section className="desk">
      <div className="desk-top"><h1>Your desk</h1><p className="quiet">Watchlist, night hour, ceiling, pages.</p></div>
      <div className="card gate" data-testid="gate">
        {view.state === "loading" ? <p role="status">Looking for your desk.</p> : view.state === "closed" ? (
          <><h2>The desk is closed here</h2><p>{view.why}</p><div className="chips"><Link className="btn btn-lime" href="/#read">Read an address</Link><button type="button" className="btn btn-dark" onClick={() => { setView({ state: "loading" }); void load(); }}>Look again</button></div></>
        ) : (
          <>
            <h2>{address ? "One signature, then you are in" : "Connect a wallet to begin"}</h2>
            <p>{address ? `Your wallet ${shortAddress(address)} will show a short text. Signing it proves that the wallet is yours. It is not a transaction and gives no permission.` : "Your watchlist belongs to a wallet address, so no email and no password are needed. Your balance does not matter."}</p>
            <button type="button" className="btn btn-lime" disabled={busy} onClick={signIn} data-testid="sign-in"><Icon name="wallet" />{busy ? "Look at your wallet" : address ? "Sign in" : "Connect wallet"}</button>
            {error ? <p className="warning" role="alert">{error}</p> : null}
            <p className="micro">Kept for you: the list, your settings, {LIMITS.keepNights} nights of pages. One button deletes all of it. <Link href="/privacy" className="under">Privacy</Link></p>
          </>
        )}
      </div>
    </section>
  );
}

function Inside({ me, wallet, reload, set, signOut, gone }: { me: Me; wallet: string | null; reload: () => Promise<void>; set: (me: Me) => void; signOut: () => void; gone: () => void }) {
  const [draft, setDraft] = useState<Settings>(() => me.account ?? { items: [], hour: 5, zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", cap: LIMITS.nightChoices[1], on: true });
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const clean = (d: Settings) => JSON.stringify([d.items.map((i) => [i.kind, i.address, i.label]), d.hour, d.zone, d.cap, d.on]);
  const dirty = !me.account || clean(draft) !== clean(me.account);

  const save = async () => {
    setBusy(true);
    const r = await call<Me>("/api/me", "PUT", draft);
    setBusy(false);
    if (r.status !== 200) return setSaid({ ok: false, text: r.data.error ?? "Not saved." });
    set(r.data);
    setDraft(r.data.account!);
    setSaid({ ok: true, text: `Saved. ${comes(r.data) || "No night is planned."}` });
  };
  const show = useCallback(async (night: string, scroll = true) => {
    setAsked(night);
    const r = await call<Brief>(`/api/briefs?night=${night}`);
    if (r.status !== 200) return setSaid({ ok: false, text: r.data.error ?? "This page could not be opened." });
    setBrief(r.data);
    if (scroll) page.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    void reload();
  }, [reload]);
  const run = async () => {
    setSaid(null);
    const r = await call("/api/me/run", "POST", {});
    if (r.status !== 202) return setSaid({ ok: false, text: r.data.error ?? "It could not be started." });
    await reload();
  };
  // While a page is being made the desk looks every two seconds, otherwise once a minute.
  const running = me.running;
  const newest = me.briefs[0]?.night;
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) void reload(); }, running ? 2_000 : 60_000);
    return () => clearInterval(t);
  }, [running, reload]);
  const first = useRef<string | undefined>(undefined);
  useEffect(() => {
    // Opens the newest page on arrival, and again when a newer one has been made.
    if (!newest || running || first.current === newest) return;
    first.current = newest;
    void show(newest, false);
  }, [newest, running, show]);
  useEffect(() => {
    const hear = (e: MessageEvent) => { if (e.data === "brief") void reload(); };
    navigator.serviceWorker?.addEventListener("message", hear);
    return () => navigator.serviceWorker?.removeEventListener("message", hear);
  }, [reload]);
  const remove = async () => {
    if (!window.confirm("Delete your list, all pages and your settings? This cannot be undone.")) return;
    const r = await call("/api/me", "DELETE", { confirm: "delete" });
    if (r.status === 200) gone();
    else setSaid({ ok: false, text: r.data.error ?? "Nothing was deleted." });
  };

  return (
    <section className="desk" data-testid="desk">
      <div className="desk-top"><h1>Your desk</h1><p className="quiet"><code>{shortAddress(me.address)}</code>{wallet && wallet.toLowerCase() !== me.address ? ", signed in with another wallet than the connected one" : ""} <button type="button" className="under" onClick={signOut}>Sign out</button></p></div>
      <div className="desk-grid">
        <div>
          <section className="card panel" ref={page} style={{ scrollMarginTop: 90 }} data-testid="brief">
            {running ? <p className="notice" role="status" data-testid="running">{running}</p> : null}
            {brief ? <BriefPage b={brief} /> : <><h2>No page yet</h2><p className="quiet">{me.account?.items.length ? "The first one arrives after your hour. You can also ask for one now." : "Put an address on the list, choose your hour and save."}</p></>}
          </section>
        </div>
        <div>
          <section className="card panel">
            <h2>Inbox<small>{me.briefs.length ? `${me.briefs.length} kept` : "empty"}</small></h2>
            <div className="briefs">{me.briefs.map((b) => <button key={b.night} type="button" aria-pressed={asked === b.night} onClick={() => show(b.night)}>{b.read ? null : <i className="new" title="Not read yet" />}<span>{nightName(b.night, b.at)}</span><small>{b.changed} changed</small></button>)}</div>
            <button type="button" className="btn btn-dark" style={{ width: "100%", marginTop: 10 }} disabled={Boolean(running) || Boolean(me.byHandAt) || !me.account?.items.length || dirty} onClick={run} data-testid="run-now"><Icon name="play" size={13} />{running ? "At work" : me.byHandAt ? "Page by hand is used" : "Make a page now"}</button>
            <p className="micro" style={{ marginTop: 8 }}>One by hand in {LIMITS.byHandHours} hours, over the last {LIMITS.firstHours} hours, with a ceiling of its own.{me.byHandAt ? ` The next one from ${moment(me.byHandAt)}.` : ""}{dirty && me.account ? " Save your changes first." : ""}</p>
          </section>
          <List draft={draft} setDraft={setDraft} />
          <section className="card panel stack">
            <h2 style={{ marginBottom: 0 }}>The night</h2>
            <div className="toggle"><span id="nights-on">Work every night</span><button type="button" role="switch" aria-checked={draft.on} aria-labelledby="nights-on" onClick={() => setDraft({ ...draft, on: !draft.on })} /></div>
            <div className="fields">
              <label className="field">Start at<select value={draft.hour} onChange={(e) => setDraft({ ...draft, hour: +e.target.value })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}</select></label>
              <Zone value={draft.zone} set={(zone) => setDraft({ ...draft, zone })} />
            </div>
            <div className="field"><span id="cap-label">Ceiling for one night</span><div className="caps" role="group" aria-labelledby="cap-label">{LIMITS.nightChoices.map((c) => <button key={c} type="button" aria-pressed={draft.cap === c} onClick={() => setDraft({ ...draft, cap: c })}>{usd(c, 3)}</button>)}</div></div>
            <button type="button" className="btn btn-lime" disabled={!dirty || busy || !draft.items.length} onClick={save} data-testid="save">{busy ? "Saving" : dirty ? "Save" : "Saved"}</button>
            {!draft.items.length && me.account ? <p className="micro">An empty list cannot be saved. To leave, use &quot;Delete everything&quot;.</p> : null}
            {me.account && !dirty && !said && me.next ? <p className="quiet" data-testid="next">{comes(me)}</p> : null}
            {said ? <p className={said.ok ? "quiet" : "warning"} role="status" data-testid="said">{said.text}</p> : null}
            {!me.server.nights ? <p className="notice">The night clock is off on this server, so pages come only by hand.</p> : null}
            {!me.server.summaries ? <p className="notice" data-testid="facts-only">The model is not configured on this server, so no lines are picked for the top. Pages hold every line from the chain and cost nothing.</p> : null}
          </section>
          <Notes me={me} reload={reload} />
          <section className="card panel"><h2>Leave</h2><p className="quiet" style={{ marginBottom: 14 }}>Removes your list, pages, settings and browsers from the store, and signs you out in every browser. A place nobody visits for {LIMITS.idleDays} days is emptied the same way.</p><button type="button" className="btn btn-dark danger" onClick={remove} data-testid="delete"><Icon name="trash" />Delete everything</button></section>
        </div>
      </div>
    </section>
  );
}

function Zone({ value, set }: { value: string; set: (z: string) => void }) {
  const [all] = useState(() => { try { return [...new Set([value, "UTC", ...Intl.supportedValuesOf("timeZone")])]; } catch { return [value, "UTC"]; } });
  return <label className="field">Time zone<select value={value} onChange={(e) => set(e.target.value)}>{all.map((z) => <option key={z}>{z}</option>)}</select></label>;
}

function List({ draft, setDraft }: { draft: Settings; setDraft: (d: Settings) => void }) {
  const [kind, setKind] = useState<"token" | "wallet">("token");
  const [address, setAddress] = useState("");
  const [label, setLabel] = useState("");
  const [wrong, setWrong] = useState("");
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const a = address.trim().toLowerCase();
    if (!isAddress(a)) return setWrong("An address is 0x and 40 more characters.");
    if (draft.items.some((i) => i.address === a && i.kind === kind)) return setWrong("This one is on the list already.");
    setDraft({ ...draft, items: [...draft.items, { id: `${kind[0]}${a.slice(2)}`, kind, address: a, label: label.trim().slice(0, 24) }] });
    setAddress("");
    setLabel("");
    setWrong("");
  };
  return (
    <section className="card panel">
      <h2>Watchlist<small>{draft.items.length} of {LIMITS.tasks}</small></h2>
      <ul className="entries" data-testid="entries">{draft.items.map((i) => <li key={i.id}><Icon name={i.kind} /><span><b>{i.label || (i.kind === "token" ? "Token" : "Wallet")}</b><code>{shortAddress(i.address, 10, 8)}</code></span><button type="button" className="round" aria-label={`Take ${i.label || shortAddress(i.address)} off the list`} onClick={() => setDraft({ ...draft, items: draft.items.filter((x) => x !== i) })}><Icon name="close" size={13} /></button></li>)}</ul>
      {draft.items.length < LIMITS.tasks ? (
        <form className="adder" onSubmit={add} noValidate>
          <div className="seg" role="group" aria-label="Kind of address">{(["token", "wallet"] as const).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}><Icon name={k} size={14} />{k === "token" ? "Token" : "Wallet"}</button>)}</div>
          <label className="field">Address<input value={address} onChange={(e) => { setAddress(e.target.value); setWrong(""); }} placeholder="0x…" autoComplete="off" spellCheck={false} maxLength={60} aria-invalid={Boolean(wrong)} /></label>
          <label className="field">Name, if you like<input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={24} autoComplete="off" /></label>
          {wrong ? <p className="warning" role="alert">{wrong}</p> : null}
          <button className="btn btn-dark" data-testid="add"><Icon name="plus" size={14} />Add to the list</button>
        </form>
      ) : <p className="micro">The list is full. Take one off to add another.</p>}
    </section>
  );
}

function BriefPage({ b }: { b: Brief }) {
  const changed = b.sections.reduce((n, s) => n + s.facts.filter((f) => f.state === "changed").length, 0);
  return (
    <div className="brief-page">
      <h2 style={{ marginBottom: 0 }}>{nightName(b.night, b.finished)}<button type="button" className="btn btn-dark btn-small" onClick={() => saveFile(`noctask-${b.night}.json`, b)}><Icon name="save" size={13} />Save all</button></h2>
      <div className="brief-head">
        <p><b>{changed}</b>lines changed</p><p><b>{b.sections.length}</b>of {b.sections.length + b.left.length} tasks done</p><p><b data-testid="brief-cost">{usd(b.nano, 5)}</b>of {usd(b.cap, 3)} spent</p><p><b>{b.reads}</b>chain questions</p>
      </div>
      {b.left.length ? <ul className="notice stack" style={{ marginBottom: 20 }} data-testid="left-out">{b.left.map((l) => <li key={l.address}><b>Left out: {l.label || shortAddress(l.address)}.</b> {l.why}</li>)}</ul> : null}
      {b.sections.map((s) => <SectionView key={`${b.night}${s.item.id}`} s={s} />)}
      <details style={{ marginTop: 26 }}><summary className="under" style={{ cursor: "pointer" }}>Log of the whole night</summary><div style={{ marginTop: 16 }}><StepList steps={b.steps} /></div></details>
    </div>
  );
}
