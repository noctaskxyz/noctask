import { LIMITS } from "@/config/limits";

/*
 * Which night is it for a user? One night has the name of the local date on which it is due, so it can only exist once: also when a clock change skips
 * the hour, repeats it, or the server was off at that moment.
 */
export function validZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || zone.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
export function local(now: number, zone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}
/** The most recent night that is due, and how many hours ago it became due. */
export function dueNight(now: number, zone: string, hour: number): { night: string; late: number } {
  const t = local(now, zone);
  const today = t.hour >= hour;
  const night = today ? t.date : new Date(Date.parse(`${t.date}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  return { night, late: t.hour - hour + (today ? 0 : 24) + t.minute / 60 };
}
/** When the next night starts, looked for in steps of a quarter of an hour; null when nights are off. */
export function nextNight(now: number, a: Parameters<typeof shouldRun>[1]): number | null {
  const quarter = 900_000;
  for (let t = now; t < now + 4 * 86_400_000; t = Math.floor(t / quarter + 1) * quarter) if (shouldRun(t, a)) return t;
  return null;
}
/** Should this night start now? An account made after the hour waits for the next night. */
export function shouldRun(now: number, a: { zone: string; hour: number; on: boolean; since: number; lastNight?: string }): string | null {
  if (!a.on) return null;
  const { night, late } = dueNight(now, a.zone, a.hour);
  if (late > LIMITS.graceHours || (a.lastNight !== undefined && a.lastNight >= night)) return null;
  return a.since > now - late * 3_600_000 ? null : night;
}
