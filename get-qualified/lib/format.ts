import { localParts, zonedTime } from "@/lib/time";

export function money(n: number | string | null | undefined, compact = false) {
  const v = Number(n);
  if (n === null || n === undefined || n === "" || !Number.isFinite(v)) return "—";
  return v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: compact || v >= 1000 ? 0 : 2,
    ...(compact ? { notation: "compact" } : {}),
  });
}

/** "3h ago", "2d ago". */
export function ago(iso: string | null | undefined) {
  if (!iso) return "—";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function dateTime(iso: string, timeZone: string) {
  return new Date(iso).toLocaleString("en-US", { timeZone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function timeOnly(iso: string, timeZone: string) {
  return new Date(iso).toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
}

/** Start of today / this week (Mon) / this month in the org's time zone. */
export function rangeStart(range: string, timeZone: string): Date | null {
  const p = localParts(new Date(), timeZone);
  if (range === "today") return zonedTime(p.year, p.month, p.day, 0, 0, timeZone);
  if (range === "week") {
    const dow = (new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() + 6) % 7; // Mon = 0
    const d = new Date(Date.UTC(p.year, p.month - 1, p.day - dow));
    return zonedTime(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 0, 0, timeZone);
  }
  if (range === "month") return zonedTime(p.year, p.month, 1, 0, 0, timeZone);
  return null;
}

/** Estimated shop commission on a deal: amount × points. */
export function commission(amount: number | string | null | undefined, points: number | string | null | undefined) {
  const a = Number(amount) || 0;
  const p = Number(points) || 0;
  return Math.round(a * p) / 100;
}
