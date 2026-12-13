import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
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
  /** Makes the whole card a link to the related section (only when there is a meaningful destination). */
  to?: string;
  /** Accessible name for the link, e.g. "Открыть торговые точки". */
  linkLabel?: string;
  /** Help button next to the label. */
  help?: ReactNode;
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
export function KpiCard({ label, value, format, sub, kind, icon, loading, tone, accent = "default", className, size = "md", to, linkLabel, help }: KpiCardProps) {
  const tn = tone ?? ACCENT_TO_TONE[accent];
  const body = (
    <>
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
      <div className="flex items-start gap-0.5 break-words text-[12.5px] font-medium leading-[17px] text-ink-muted [hyphens:auto] sm:text-[13px] sm:leading-[18px]">
        <span className="min-w-0">{label}</span>
        {help}
        {to && <ChevronRight className="ml-auto mt-px h-4 w-4 shrink-0 text-ink-faint transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />}
      </div>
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
    </>
  );
  const cls = cn("flex min-w-0 flex-col px-3.5 py-3 sm:px-5 sm:py-4", className);
  if (to)
    return (
      <Link to={to} aria-label={linkLabel} className={cn("group rounded-xl border border-line bg-surface shadow-card card-interactive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-hover", cls)}>
        {body}
      </Link>
    );
  return <Card className={cls}>{body}</Card>;
}
