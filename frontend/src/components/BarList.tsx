import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

export interface BarItem {
  key: string;
  label: ReactNode;
  value: number | null | undefined;
  display: ReactNode;
  /** Secondary text on the right, under the value. */
  sub?: ReactNode;
  icon?: ReactNode;
  color?: string;
  /** Optional reference marker (e.g. peers), same scale as value. */
  marker?: number | null;
}

/**
 * Accessible horizontal bar list (HTML, not canvas): label, bar to scale from 0, formatted value.
 * Good for category comparisons where exact numbers matter.
 */
export function BarList({
  items,
  max,
  color = "rgb(var(--c-primary))",
  markerLabel,
  className,
  barClassName,
  dense,
}: {
  items: BarItem[];
  max?: number;
  color?: string;
  markerLabel?: string;
  className?: string;
  barClassName?: string;
  /** Compact rows with tighter spacing (overview). */
  dense?: boolean;
}) {
  const m = max ?? Math.max(1e-9, ...items.map((i) => Math.max(i.value ?? 0, i.marker ?? 0)));
  const pct = (v: number | null | undefined) => `${Math.max(0, Math.min(1, (v ?? 0) / m)) * 100}%`;
  return (
    <ul className={cn(dense ? "space-y-2.5" : "space-y-3.5", className)}>
      {items.map((it) => (
        <li key={it.key}>
          <div className="flex items-center gap-2.5">
            {it.icon}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[13px] text-ink">{it.label}</span>
                <span className="shrink-0 text-[13px] font-semibold tabular-nums text-ink">{it.display}</span>
              </div>
              <div className={cn("relative h-1.5 rounded-full bg-ink/[0.06]", dense ? "mt-1" : "mt-1.5")}>
                <div
                  className={cn("absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out", barClassName)}
                  style={{ width: pct(it.value), background: it.color ?? color }}
                />
                {it.marker != null && (
                  <span
                    className="absolute -top-1 h-3.5 w-0.5 -translate-x-1/2 rounded bg-ink/60"
                    style={{ left: pct(it.marker) }}
                    title={markerLabel}
                    aria-hidden
                  />
                )}
              </div>
              {it.sub && <div className={cn("text-[12px] text-ink-muted", dense ? "mt-0.5 leading-4" : "mt-1")}>{it.sub}</div>}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
