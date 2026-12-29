import webpush from "web-push";
import { BRAND } from "@/config/brand";

/*
 * Browser notifications (Web Push). A browser hands over an address of its maker's push service. Only the services below are ever contacted, so nobody
 * can make this server call a place of their choice. The message says that a report is ready and nothing about what is in it.
 */
export type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };
const HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/, /^([a-z0-9-]+\.)?push\.apple\.com$/];

export function validSub(x: unknown): Sub | null {
  const s = x as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (typeof s?.endpoint !== "string" || s.endpoint.length > 1_000 || typeof s.keys?.p256dh !== "string" || typeof s.keys.auth !== "string") return null;
  if (!/^[A-Za-z0-9_-]{80,100}=*$/.test(s.keys.p256dh) || !/^[A-Za-z0-9_-]{16,32}=*$/.test(s.keys.auth)) return null;
  try {
    const u = new URL(s.endpoint);
    if (u.protocol !== "https:" || u.port || u.username || u.password || !HOSTS.some((h) => h.test(u.hostname))) return null;
    return { endpoint: u.href, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
  } catch {
    return null;
  }
}
export function vapid() {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: key, VAPID_SUBJECT: subject } = process.env;
  return pub && key ? { publicKey: pub, privateKey: key, subject: subject || BRAND.url } : null;
}
export type Send = (s: Sub, payload: string) => Promise<number>;
const real: Send = async (s, payload) => {
  const v = vapid();
  if (!v) return 0;
  const r = webpush.generateRequestDetails(s, payload, { vapidDetails: v, TTL: 12 * 3600, urgency: "normal" });
  const res = await fetch(r.endpoint, { method: "POST", headers: r.headers as Record<string, string>, body: new Uint8Array(r.body as Buffer), redirect: "error", signal: AbortSignal.timeout(10_000) });
  await res.body?.cancel().catch(() => undefined);
  return res.status;
};
/** Sends to every browser of a user and returns those that still exist. */
export async function notify(list: Sub[], send: Send = real): Promise<Sub[]> {
  const payload = JSON.stringify({ title: "Your morning brief is ready", body: "Open it to see what changed overnight.", url: "/app" });
  const keep = await Promise.all(list.map(async (s) => (validSub(s) ? ([404, 410].includes(await send(s, payload).catch(() => 0)) ? null : s) : null)));
  return keep.filter((s): s is Sub => s !== null);
}
