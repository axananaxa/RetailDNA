import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ru, type Messages } from "./ru";
import { en } from "./en";
import { kk } from "./kk";
import type { DeepPartial, Lang, Leaves } from "./types";
import { setFormatLang } from "@/utils/format";

export type { Lang } from "./types";
export type TKey = Leaves<typeof ru>;
type Vars = Record<string, string | number>;

const dictionaries: Record<Lang, DeepPartial<Messages>> = { ru, kk, en };
export const LANGS: { code: Lang; label: string }[] = [
  { code: "ru", label: "RU" },
  { code: "kk", label: "KZ" },
  { code: "en", label: "EN" },
];

const lookup = (dict: unknown, key: string): string | undefined => {
  let cur: unknown = dict;
  for (const part of key.split(".")) {
    if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else return undefined;
  }
  return typeof cur === "string" ? cur : undefined;
};

const interpolate = (s: string, vars?: Vars) =>
  vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;

/** Resolve a key for a language with fallback to Russian. */
export function translate(lang: Lang, key: TKey, vars?: Vars): string {
  const s = lookup(dictionaries[lang], key) ?? lookup(ru, key) ?? key;
  return interpolate(s, vars);
}

/** Russian plural: forms "one|few|many". */
export function pluralRu(n: number, forms: string): string {
  const [one, few, many] = forms.split("|");
  const a = Math.abs(Math.trunc(n)) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many ?? one;
  if (b > 1 && b < 5) return few ?? one;
  if (b === 1) return one;
  return many ?? one;
}

interface I18nCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: TKey, vars?: Vars) => string;
}

const Ctx = createContext<I18nCtx | null>(null);
const STORAGE_KEY = "retaildna.lang";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    let saved: string | null = null;
    try {
      saved = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    } catch {
      /* storage unavailable */
    }
    const initial: Lang = saved === "kk" || saved === "en" ? saved : "ru";
    // Number/date formatting and <html lang> must match the language from the very first render.
    setFormatLang(initial);
    if (typeof document !== "undefined") document.documentElement.lang = initial;
    return initial;
  });
  const setLang = useCallback((l: Lang) => {
    setFormatLang(l); // before re-render, so every fmt* call in the next render uses the new locale
    setLangState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = l;
  }, []);
  // Keep several open tabs in the same language (and update open panels/dialogs without a reload).
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      const l = e.newValue;
      if ((l === "ru" || l === "kk" || l === "en") && l !== lang) {
        setFormatLang(l);
        setLangState(l);
        document.documentElement.lang = l;
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [lang]);
  const t = useCallback((key: TKey, vars?: Vars) => translate(lang, key, vars), [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}

export const useT = () => useI18n().t;
