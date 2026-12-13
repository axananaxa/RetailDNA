import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useT } from "@/i18n";
import { cn } from "@/utils/cn";

/**
 * Single toast system (V4.2). Bottom-right on desktop, bottom (above the home indicator) on phones.
 * - `key` de-duplicates: a toast with the same key replaces the visible one instead of stacking.
 * - Max 3 visible; errors stay longer. Hover/focus pauses auto-dismiss.
 * - Polite live region for success/info, assertive for error/warning (screen readers).
 * Use sparingly: only for results of user actions that are not otherwise visible.
 */
export type ToastTone = "success" | "error" | "warning" | "info";
export interface ToastInput {
  tone?: ToastTone;
  title: string;
  description?: string;
  key?: string;
  /** ms; default 4000 (errors 7000). 0 = stays until closed. */
  duration?: number;
}
interface ToastItem extends Required<Pick<ToastInput, "tone" | "title">> {
  id: number;
  key: string;
  description?: string;
  duration: number;
  leaving?: boolean;
}

const Ctx = createContext<{ show: (t: ToastInput) => void; dismiss: (key: string) => void } | null>(null);

const ICON = { success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info } as const;
const TONE = {
  success: "text-success",
  error: "text-danger",
  warning: "text-warning-strong",
  info: "text-forecast",
} as const;

function ToastView({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  const t = useT();
  const Icon = ICON[item.tone];
  const timer = useRef<number>();
  const start = useCallback(() => {
    if (item.duration > 0) timer.current = window.setTimeout(onClose, item.duration);
  }, [item.duration, onClose]);
  const stop = () => window.clearTimeout(timer.current);
  useEffect(() => {
    start();
    return stop;
  }, [start, item.id]);
  return (
    <div
      role={item.tone === "error" || item.tone === "warning" ? "alert" : "status"}
      onMouseEnter={stop}
      onMouseLeave={start}
      onFocus={stop}
      onBlur={start}
      className={cn(
        "pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-line bg-surface p-3 pr-1.5 shadow-pop sm:w-[380px]",
        item.leaving ? "animate-toast-out" : "animate-toast-in",
      )}
    >
      <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", TONE[item.tone])} aria-hidden />
      <div className="min-w-0 flex-1 pt-px">
        <div className="text-[13.5px] font-semibold leading-5 text-ink">{item.title}</div>
        {item.description && <div className="mt-0.5 text-[12.5px] leading-[18px] text-ink-soft">{item.description}</div>}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
        aria-label={t("common.close")}
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const remove = useCallback((id: number) => {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    window.setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 170);
  }, []);

  const show = useCallback((input: ToastInput) => {
    seq.current += 1;
    const tone = input.tone ?? "info";
    const item: ToastItem = {
      id: seq.current,
      key: input.key ?? `${tone}:${input.title}`,
      tone,
      title: input.title,
      description: input.description,
      duration: input.duration ?? (tone === "error" ? 7000 : 4000),
    };
    setItems((xs) => [...xs.filter((x) => x.key !== item.key), item].slice(-3));
  }, []);

  const dismiss = useCallback((key: string) => setItems((xs) => xs.filter((x) => x.key !== key)), []);
  const value = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-[60] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:items-end"
      >
        {items.map((it) => (
          <ToastView key={it.id} item={it} onClose={() => remove(it.id)} />
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useToast must be used inside <ToastProvider>");
  return c;
}
