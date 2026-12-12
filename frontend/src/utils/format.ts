/**
 * ru-RU number formatting. Group separator is a narrow no-break space (U+202F),
 * decimal separator a comma. Missing values render as an em dash.
 */
const NNBSP = " ";
const DASH = "—";

type Num = number | null | undefined;
const ok = (n: Num): n is number => typeof n === "number" && Number.isFinite(n);

const nf = (min: number, max: number) =>
  new Intl.NumberFormat("ru-RU", { minimumFractionDigits: min, maximumFractionDigits: max });

const cache = new Map<string, Intl.NumberFormat>();
const getNf = (min: number, max: number) => {
  const k = `${min}:${max}`;
  let f = cache.get(k);
  if (!f) {
    f = nf(min, max);
    cache.set(k, f);
  }
  return f;
};

const fix = (s: string) => s.replace(/[  \s]/g, NNBSP).replace("-", "−");

/** 1234567.8 → "1 234 568"; digits = max fraction digits. */
export function fmtNumber(n: Num, digits = 0, minDigits = 0): string {
  if (!ok(n)) return DASH;
  return fix(getNf(Math.min(minDigits, digits), digits).format(n));
}

/** Smart precision for small quantities: <10 → 1 decimal, otherwise integer. */
export function fmtQty(n: Num): string {
  if (!ok(n)) return DASH;
  const a = Math.abs(n);
  if (a === 0) return "0";
  if (a < 1) return fmtNumber(n, 2);
  if (a < 10) return fmtNumber(n, 1);
  return fmtNumber(n, 0);
}

export function fmtMoney(n: Num): string {
  if (!ok(n)) return DASH;
  return `${fmtNumber(n, 0)}${NNBSP}₸`;
}

/** Compact: "12,4 млн ₸", "850 тыс ₸", "1,2 млрд ₸". */
export function fmtCompact(n: Num, unit = ""): string {
  if (!ok(n)) return DASH;
  const a = Math.abs(n);
  const suffix = unit ? `${NNBSP}${unit}` : "";
  if (a >= 1e9) return `${fmtNumber(n / 1e9, a >= 1e11 ? 0 : 1)}${NNBSP}млрд${suffix}`;
  if (a >= 1e6) return `${fmtNumber(n / 1e6, a >= 1e8 ? 0 : 1)}${NNBSP}млн${suffix}`;
  if (a >= 1e4) return `${fmtNumber(n / 1e3, 0)}${NNBSP}тыс${suffix}`;
  return `${fmtQty(n)}${suffix}`;
}

export const fmtMoneyCompact = (n: Num) => fmtCompact(n, "₸");

export function fmtUnits(n: Num, compact = false): string {
  if (!ok(n)) return DASH;
  return compact ? fmtCompact(n, "шт") : `${fmtQty(n)}${NNBSP}шт`;
}

export function fmtKg(n: Num): string {
  if (!ok(n)) return DASH;
  if (Math.abs(n) >= 10000) return `${fmtNumber(n / 1000, 1)}${NNBSP}т`;
  return `${fmtQty(n)}${NNBSP}кг`;
}

/** 0.234 → "23,4 %". Values are shares in [0..1]. */
export function fmtPct(n: Num, digits = 1): string {
  if (!ok(n)) return DASH;
  return `${fmtNumber(n * 100, digits)}${NNBSP}%`;
}

/**
 * Scenario probability (p_pack): an empirical estimate, never shown as 0 % or 100 %.
 * 0.999 → "≥99 %", 0.004 → "<1 %", 0.73 → "73 %".
 */
export function fmtProb(n: Num): string {
  if (!ok(n)) return DASH;
  if (n >= 0.99) return `≥99${NNBSP}%`;
  if (n < 0.01) return `<1${NNBSP}%`;
  return fmtPct(n, 0);
}

export function fmtRatio(n: Num, digits = 2): string {
  if (!ok(n)) return DASH;
  return fmtNumber(n, digits, digits);
}

const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const MONTHS_LONG = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];

/** "2025-12" → "дек 25" (short) / "дек 2025" (long). */
export function fmtMonth(ym: string | null | undefined, style: "short" | "long" | "full" = "short"): string {
  if (!ym) return DASH;
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  if (!(idx >= 0 && idx < 12)) return ym;
  if (style === "full") return `${MONTHS_LONG[idx]} ${y}`;
  return style === "long" ? `${MONTHS_SHORT[idx]} ${y}` : `${MONTHS_SHORT[idx]} ${y.slice(2)}`;
}

/** "2026-11-20" → "20.11.2026". */
export function fmtDate(d: string | null | undefined): string {
  if (!d) return DASH;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : d;
}

export const isNum = ok;
