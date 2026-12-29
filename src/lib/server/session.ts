import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { hashMessage, verifyMessage } from "viem";
import { BRAND, CHAIN, isAddress } from "@/config/brand";
import { Reader, visitors } from "@/lib/chain/node";
import { word } from "@/lib/chain/abi";
import { closeSession, KEY, openSession } from "@/lib/night/accounts";
import { getStore, type Store } from "@/lib/server/store";

/*
 * Sign-in with a wallet (the ERC-4361 text). The server writes the message, keeps it for five minutes under a random number, and takes it out once.
 * The browser gets a random key in a cookie that scripts cannot read; the store only holds its hash. The signature proves who asks, and nothing more:
 * it is no transaction and gives no permission.
 */
const COOKIE = "noctask_session";
const WEEK = 7 * 86_400;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const random = () => randomBytes(24).toString("hex");

/** The host the visitor is on. Only our own domain and this computer are ever written into a message. */
export function ownHost(request: Request): string | null {
  const host = (request.headers.get("host") ?? "").toLowerCase();
  return host === BRAND.domain || /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host) ? host : null;
}
/** Requests that change something must come from our own pages. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = ownHost(request);
  return Boolean(origin && host && (origin === `https://${host}` || origin === `http://${host}`));
}

export async function challenge(store: Store, address: string, host: string): Promise<string> {
  const nonce = random().slice(0, 24);
  const scheme = host === BRAND.domain ? "https" : "http";
  const message = `${host} wants you to sign in with your Ethereum account:\n${address}\n\nOpen your ${BRAND.name} watchlist. This is not a transaction and gives no permission.\n\nURI: ${scheme}://${host}\nVersion: 1\nChain ID: ${CHAIN.id}\nNonce: ${nonce}\nIssued At: ${new Date().toISOString()}`;
  await store.set(`nonce:${nonce}`, message, 300);
  return message;
}

export async function signIn(store: Store, address: string, message: string, signature: string): Promise<boolean> {
  const nonce = message.match(/\nNonce: ([0-9a-f]{24})\n/)?.[1];
  if (!nonce || !isAddress(address) || !/^0x([0-9a-fA-F]{2}){1,2048}$/.test(signature)) return false;
  if ((await store.take(`nonce:${nonce}`)) !== message || !message.includes(`\n${address}\n`)) return false;
  let good = signature.length === 132 && (await verifyMessage({ address, message, signature: signature as `0x${string}` }).catch(() => false));
  if (!good) {
    // A wallet that is a contract answers for itself (ERC-1271).
    const sig = signature.slice(2);
    const data = `0x1626ba7e${hashMessage(message).slice(2)}${word(64)}${word(sig.length / 2)}${sig.padEnd(Math.ceil(sig.length / 64) * 64, "0")}`;
    const said = await new Reader(2, visitors, Date.now() + 15_000).ask<string>("eth_call", [{ to: address, data }, "latest"]).catch(() => "");
    good = said.length === 66 && said.startsWith("0x1626ba7e");
  }
  if (!good) return false;
  const key = random();
  if (!(await openSession(store, address.toLowerCase(), sha(key)))) return false;
  (await cookies()).set(COOKIE, key, { httpOnly: true, sameSite: "strict", secure: message.startsWith(BRAND.domain), path: "/", maxAge: WEEK });
  return true;
}
/** The signed-in wallet, or null. */
export async function whoami(): Promise<string | null> {
  const store = getStore();
  const key = (await cookies()).get(COOKIE)?.value;
  return store && key && /^[0-9a-f]{48}$/.test(key) ? store.get(KEY.session(sha(key))) : null;
}
export async function signOut() {
  const jar = await cookies();
  const key = jar.get(COOKIE)?.value;
  const store = getStore();
  const address = await whoami();
  jar.delete(COOKIE);
  if (store && key && address) await closeSession(store, address, sha(key));
}
