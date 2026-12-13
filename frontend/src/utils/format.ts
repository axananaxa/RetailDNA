/**
 * Locale-aware number / unit / date formatting for RU, KK and EN.
 *
 * The active language is a module-level setting updated synchronously by the I18nProvider
 * (setFormatLang) before React re-renders, so every fmt* call in a render uses the current language.
 * Group separator: narrow no-break space (ru/kk) or comma (en). Missing values render as an em dash —
 * never as 0.
 */
import type { Lang } from "@/i18n/types";

const NNBSP = " ";
const DASH = "—";

type Num = number | null | undefined;
const ok = (n: Num): n is number => typeof n === "number" && Number.isFinite(n);

interface LocaleSpec {
  intl: string;
  /** compact suffixes for thousands / millions / billions */
  k: string;
  m: string;
  b: string;
  /** separator between number and compact suffix */
  compactSep: string;
  pcs: string;
  kg: string;
  t: string;
  m2: string;
  pctSep: string;
  yes: string;
  no: string;
  monthsShort: string[];
  monthsLong: string[];
  date: (y: string, m: string, d: string) => string;
}

const SPECS: Record<Lang, LocaleSpec> = {
  ru: {
    intl: "ru-RU",
    k: "тыс",
    m: "млн",
    b: "млрд",
    compactSep: NNBSP,
    pcs: "шт",
    kg: "кг",
    t: "т",
    m2: "м²",
    pctSep: NNBSP,
    yes: "да",
    no: "нет",
    monthsShort: ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
    monthsLong: ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"],
    date: (y, m, d) => `${d}.${m}.${y}`,
  },
  kk: {
    // Same separators as ru-RU (space + comma). Browsers' ICU often lacks kk-KZ number data
    // and silently falls back to en-US ("3,000", "11.1"), so ru-RU formatting is used for numbers.
    intl: "ru-RU",
    k: "мың",
    m: "млн",
    b: "млрд",
    compactSep: NNBSP,
    pcs: "дана",
    kg: "кг",
    t: "т",
    m2: "м²",
    pctSep: NNBSP,
    yes: "иә",
    no: "жоқ",
    monthsShort: ["қаң", "ақп", "нау", "сәу", "мам", "мау", "шіл", "там", "қыр", "қаз", "қар", "жел"],
    monthsLong: ["Қаңтар", "Ақпан", "Наурыз", "Сәуір", "Мамыр", "Маусым", "Шілде", "Тамыз", "Қыркүйек", "Қазан", "Қараша", "Желтоқсан"],
    date: (y, m, d) => `${d}.${m}.${y}`,
  },
  en: {
    intl: "en-US",
    k: "K",
    m: "M",
    b: "B",
    compactSep: "",
    pcs: "pcs",
    kg: "kg",
    t: "t",
    m2: "m²",
    pctSep: "",
    yes: "yes",
    no: "no",
    monthsShort: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    monthsLong: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    date: (y, m, d) => `${MONTHS_EN[Number(m) - 1] ?? m} ${Number(d)}, ${y}`,
  },
};
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

let LANG: Lang = "ru";
let S: LocaleSpec = SPECS.ru;

/** Called by the I18nProvider before re-rendering. */
export function setFormatLang(lang: Lang): void {
  LANG = lang;
  S = SPECS[lang] ?? SPECS.ru;
}
export const formatLang = (): Lang => LANG;
/** Localized unit words for templates: units().pcs → "шт" / "дана" / "pcs". */
export const units = () => ({ pcs: S.pcs, kg: S.kg, t: S.t, m2: S.m2 });

const cache = new Map<string, Intl.NumberFormat>();
const getNf = (min: number, max: number) => {
  const k = `${S.intl}:${min}:${max}`;
  let f = cache.get(k);
  if (!f) {
    f = new Intl.NumberFormat(S.intl, { minimumFractionDigits: min, maximumFractionDigits: max });
    cache.set(k, f);
  }
  return f;
};

const fix = (s: string) => s.replace(/[  \s]/g, NNBSP).replace("-", "−");

/** 1234567.8 → "1 234 568" (ru/kk) / "1,234,568" (en); digits = max fraction digits. */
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

/** Compact: "12,4 млн ₸" / "12,4 млн ₸" / "12.4M ₸". */
export function fmtCompact(n: Num, unit = ""): string {
  if (!ok(n)) return DASH;
  const a = Math.abs(n);
  const suffix = unit ? `${NNBSP}${unit}` : "";
  if (a >= 1e9) return `${fmtNumber(n / 1e9, a >= 1e11 ? 0 : 1)}${S.compactSep}${S.b}${suffix}`;
  if (a >= 1e6) return `${fmtNumber(n / 1e6, a >= 1e8 ? 0 : 1)}${S.compactSep}${S.m}${suffix}`;
  if (a >= 1e4) return `${fmtNumber(n / 1e3, 0)}${S.compactSep}${S.k}${suffix}`;
  return `${fmtQty(n)}${suffix}`;
}

export const fmtMoneyCompact = (n: Num) => fmtCompact(n, "₸");

/** Units with the localized word: "174 шт" / "174 дана" / "174 pcs". */
export function fmtUnits(n: Num, compact = false): string {
  if (!ok(n)) return DASH;
  return compact ? fmtCompact(n, S.pcs) : `${fmtQty(n)}${NNBSP}${S.pcs}`;
}
/** Alias used in tooltips and tables. */
export const fmtPcs = (n: Num) => fmtUnits(n);

export function fmtKg(n: Num): string {
  if (!ok(n)) return DASH;
  if (Math.abs(n) >= 10000) return `${fmtNumber(n / 1000, 1)}${NNBSP}${S.t}`;
  return `${fmtQty(n)}${NNBSP}${S.kg}`;
}

export function fmtArea(n: Num): string {
  if (!ok(n)) return DASH;
  return `${fmtNumber(n)}${NNBSP}${S.m2}`;
}

/** 0.234 → "23,4 %" (ru/kk) / "23.4%" (en). Values are shares in [0..1]. */
export function fmtPct(n: Num, digits = 1): string {
  if (!ok(n)) return DASH;
  return `${fmtNumber(n * 100, digits)}${S.pctSep}%`;
}

/**
 * Scenario probability (p_pack): an empirical estimate, never shown as 0 % or 100 %.
 * 0.999 → "≥99 %", 0.004 → "<1 %", 0.73 → "73 %".
 */
export function fmtProb(n: Num): string {
  if (!ok(n)) return DASH;
  if (n >= 0.99) return `≥99${S.pctSep}%`;
  if (n < 0.01) return `<1${S.pctSep}%`;
  return fmtPct(n, 0);
}

export function fmtRatio(n: Num, digits = 2): string {
  if (!ok(n)) return DASH;
  return fmtNumber(n, digits, digits);
}

export const fmtBool = (v: boolean) => (v ? S.yes : S.no);

/** "2025-12" → "дек 25" (short) / "дек 2025" (long) / "Декабрь 2025" (full). */
export function fmtMonth(ym: string | null | undefined, style: "short" | "long" | "full" = "short"): string {
  if (!ym) return DASH;
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  if (!(idx >= 0 && idx < 12)) return ym;
  if (style === "full") return `${S.monthsLong[idx]} ${y}`;
  return style === "long" ? `${S.monthsShort[idx]} ${y}` : `${S.monthsShort[idx]} ${y.slice(2)}`;
}

/** "2026-11-20" → "20.11.2026" (ru/kk) / "Nov 20, 2026" (en). */
export function fmtDate(d: string | null | undefined): string {
  if (!d) return DASH;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m ? S.date(m[1], m[2], m[3]) : d;
}

export const isNum = ok;
