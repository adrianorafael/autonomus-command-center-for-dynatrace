/** Formatting helpers (English, user locale for dates). */
export function ago(iso: string | undefined, now = Date.now()): string {
  if (!iso) return "—";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function duration(sec: number | undefined): string {
  if (sec === undefined || !Number.isFinite(sec)) return "—";
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
}

export function clock(iso: string | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
}

export function dateTime(iso: string | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

export function since(iso: string | undefined, now = Date.now()): number {
  return iso ? Math.max(0, (now - new Date(iso).getTime()) / 1000) : 0;
}

export const num = (n: number | undefined) => (n === undefined ? "—" : n.toLocaleString("en-US"));

export const money = (n: number | undefined) => (n === undefined ? "—" : n >= 1000 ? `${Math.round(n / 1000).toLocaleString("en-US")}k` : String(n));

export const pct = (n: number | undefined, digits = 0) => (n === undefined ? "—" : `${n.toFixed(digits)}%`);
