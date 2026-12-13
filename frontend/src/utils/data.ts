/** Defensive helpers for API data whose shape may drift from the contract. */
export const arr = <T,>(x: T[] | null | undefined | unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
export const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
export const sum = (xs: number[]) => xs.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);

export function sortBy<T>(rows: T[], get: (r: T) => number | string | null | undefined, dir: "asc" | "desc" = "desc"): T[] {
  const m = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = get(a);
    const vb = get(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * m;
    return String(va).localeCompare(String(vb), "ru") * m;
  });
}

export const uniq = <T,>(xs: T[]) => Array.from(new Set(xs));

export const RISK_ORDER: Record<string, number> = { low: 0, medium: 1, high: 2 };

export function humanizeKey(k: string): string {
  const s = k.replace(/_/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "сеть" → "Сеть" (data values from the API are lower-case). */
export const capitalize = (s: string | null | undefined): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
