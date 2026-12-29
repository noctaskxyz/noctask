"use client";

import { useEffect, useState } from "react";
import { call, type Me } from "@/components/app/Desk";
import { Icon } from "@/components/site/Icon";

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Turns browser notes on and off for this browser. The inbox works in any case. */
export function Notes({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [can, setCan] = useState<boolean | null>(null);
  const [here, setHere] = useState(false);
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const ok = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    void (ok ? navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()) : Promise.resolve(null)).catch(() => null).then((s) => { setCan(ok); setHere(Boolean(s)); });
  }, []);
  const on = async () => {
    setBusy(true);
    setSaid("");
    try {
      if ((await Notification.requestPermission()) !== "granted") throw new Error("Your browser does not allow notes from this site. The inbox still works.");
      const r = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(me.server.push!) });
      const x = await call("/api/me/push", "POST", s.toJSON());
      if (x.status !== 200) {
        await s.unsubscribe();
        throw new Error(x.data.error);
      }
      setHere(true);
      await reload();
    } catch (e) {
      setSaid((e as Error).message || "This browser could not be registered.");
    }
    setBusy(false);
  };
  const off = async () => {
    setBusy(true);
    const s = await navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).catch(() => null);
    await call("/api/me/push", "DELETE", s ? { endpoint: s.endpoint } : {});
    await s?.unsubscribe().catch(() => false);
    setHere(false);
    setBusy(false);
    await reload();
  };
  return (
    <section className="card panel" data-testid="notes">
      <h2>Browser note<small>{me.browsers ? `${me.browsers} on` : "off"}</small></h2>
      <p className="quiet" style={{ marginBottom: 14 }}>{!me.server.push ? "Not configured on this server. Your pages are in the inbox." : can === false ? "This browser has no push notes. Your pages are in the inbox." : "A short note when a page is ready. It never says what is in it."}</p>
      {me.server.push && can ? <button type="button" className="btn btn-dark" disabled={busy || !me.account} onClick={here ? off : on}><Icon name="bell" />{here ? "Stop on this browser" : "Allow on this browser"}</button> : null}
      {me.server.push && can && !me.account ? <p className="micro" style={{ marginTop: 8 }}>Save your list first.</p> : null}
      {said ? <p className="warning" role="alert" style={{ marginTop: 10 }}>{said}</p> : null}
    </section>
  );
}
