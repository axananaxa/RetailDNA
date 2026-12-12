import type { ReactNode } from "react";
import type { Kind } from "@/types/api";
import { Card } from "./ui/card";
import { Skeleton } from "./ui/skeleton";
import { KindBadge } from "./KindBadge";
import { AnimatedNumber } from "./AnimatedNumber";
import { cn } from "@/utils/cn";

export type KpiTone = "neutral" | "primary" | "forecast" | "success" | "danger" | "warning" | "scenario";

const ICON_TONE: Record<KpiTone, string> = {
  neutral: "bg-subtle text-ink-muted ring-line",
  primary: "bg-primary-soft text-primary-strong ring-primary/20",
  forecast: "bg-forecast-soft text-forecast-strong ring-forecast/15",
  success: "bg-success-soft text-success-strong ring-success/20",
  danger: "bg-danger-soft text-danger-strong ring-danger/15",
  warning: "bg-warning-soft text-warning-strong ring-warning/20",
  scenario: "bg-scenario-soft text-scenario ring-scenario/15",
};

export interface KpiCardProps {
  label: ReactNode;
  value: number | null | undefined;
  format: (n: number) => string;
  sub?: ReactNode;
  kind?: Kind;
  icon?: ReactNode;
  loading?: boolean;
  tone?: KpiTone;
  /** Legacy prop — mapped to `tone`. */
  accent?: "default" | "forecast" | "scenario" | "risk";
  className?: string;
  size?: "md" | "lg";
}

const ACCENT_TO_TONE: Record<NonNullable<KpiCardProps["accent"]>, KpiTone> = {
  default: "neutral",
  forecast: "forecast",
  scenario: "scenario",
  risk: "danger",
};

/**
 * KPI tile: icon + provenance on top, short label, large value, unit/context line.
 * The label gets the full card width so it never truncates in dense grids.
 * Missing values render as "—", never as 0.
 */
export function KpiCard({ label, value, format, sub, kind, icon, loading, tone, accent = "default", className, size = "md" }: KpiCardProps) {
  const tn = tone ?? ACCENT_TO_TONE[accent];
  return (
    <Card className={cn("flex min-w-0 flex-col px-3.5 py-3 sm:px-5 sm:py-4", className)}>
      {(icon || kind) && (
        <div className="mb-2 flex items-center justify-between gap-1.5 sm:mb-3 sm:gap-2">
          {icon ? (
            <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset sm:h-8 sm:w-8", ICON_TONE[tn])} aria-hidden>
              {icon}
            </span>
          ) : (
            <span />
          )}
          {kind && <KindBadge kind={kind} />}
        </div>
      )}
      <div className="break-words text-[12.5px] font-medium leading-[17px] text-ink-muted [hyphens:auto] sm:text-[13px] sm:leading-[18px]">{label}</div>
      {loading ? (
        <>
          <Skeleton className="mt-2 h-8 w-32" />
          <Skeleton className="mt-2 h-3.5 w-40" />
        </>
      ) : (
        <>
          <div
            className={cn(
              "mt-1 font-bold tracking-[-0.02em] text-ink tabular-nums",
              size === "lg" ? "text-[24px] leading-[30px] sm:text-[32px] sm:leading-[38px]" : "text-[20px] leading-[26px] sm:text-[28px] sm:leading-[34px]",
            )}
          >
            <AnimatedNumber value={value} format={format} />
          </div>
          {sub && <div className="mt-1 break-words text-[12px] leading-[17px] text-ink-muted [hyphens:auto] sm:text-[12.5px] sm:leading-[18px]">{sub}</div>}
        </>
      )}
    </Card>
  );
}
