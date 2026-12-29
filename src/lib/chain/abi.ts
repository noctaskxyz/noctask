/* The few pieces of ABI coding the reports need. Words are 32 bytes, written as 64 hex digits. */
export const hex = (n: number | bigint) => `0x${n.toString(16)}`;
export const word = (n: number | bigint) => BigInt.asUintN(256, BigInt(n)).toString(16).padStart(64, "0");
export const pad = (address: string) => address.slice(2).toLowerCase().padStart(64, "0");
export const topicOf = (address: string) => `0x${pad(address)}`;
/** Word number `i` of returned data. Missing data reads as an error, never as zero. */
export function at(data: string, i: number): bigint {
  const s = data.slice(2 + i * 64, 2 + (i + 1) * 64);
  if (s.length !== 64) throw new Error("The answer is shorter than expected");
  return BigInt(`0x${s}`);
}
export const signedAt = (data: string, i: number) => BigInt.asIntN(256, at(data, i));
export const addressIn = (w: string) => `0x${w.slice(-40).toLowerCase()}`;
export const addressAt = (data: string, i: number) => addressIn(word(at(data, i)));

/** ABI string, or the bytes32 form some old tokens use. Anything unreadable gives "". */
export function stringOf(data: string): string {
  try {
    const raw = data.slice(2);
    const bytes = raw.length === 64 ? raw.replace(/(00)+$/, "") : raw.slice(128, 128 + Number(at(data, 1)) * 2);
    if (raw.length !== 64 && at(data, 0) !== 32n) return "";
    return new TextDecoder().decode(Uint8Array.from((bytes.slice(0, 512).match(/../g) ?? []).map((b) => parseInt(b, 16))));
  } catch {
    return "";
  }
}
/** A ticker is written by strangers. Only plain letters and digits are kept, at most 12 of them, so it cannot hold a sentence, a link or markup. */
export const cleanTicker = (s: string) => s.replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
