import type { ReactNode } from "react";
import type { Kind } from "@/types/api";
import { Card } from "./ui/card";
import { Skeleton } from "./ui/skeleton";
import { KindBadge } from "./KindBadge";
import { AnimatedNumber } from "./AnimatedNumber";
import { cn } from "@/utils/cn";

export interface KpiCardProps {
  label: ReactNode;
  value: number | null | undefined;
  format: (n: number) => string;
  sub?: ReactNode;
  kind?: Kind;
  icon?: ReactNode;
  loading?: boolean;
  accent?: "default" | "forecast" | "scenario" | "risk";
  className?: string;
}

export function KpiCard({ label, value, format, sub, kind, icon, loading, accent = "default", className }: KpiCardProps) {
  return (
    <Card className={cn("relative overflow-hidden px-4 py-3.5", className)}>
      {accent !== "default" && (
        <span
          className={cn(
            "absolute inset-y-0 left-0 w-[3px]",
            accent === "forecast" && "bg-primary",
            accent === "scenario" && "bg-scenario",
            accent === "risk" && "bg-risk-high",
          )}
        />
      )}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-h-5 min-w-0 items-center gap-2 text-[12.5px] font-medium text-ink-muted">
          {icon && <span className="text-ink-faint">{icon}</span>}
          <span className="line-clamp-2 leading-4">{label}</span>
        </div>
        {kind && <KindBadge kind={kind} />}
      </div>
      {loading ? (
        <>
          <Skeleton className="mt-2.5 h-7 w-28" />
          <Skeleton className="mt-2 h-3.5 w-36" />
        </>
      ) : (
        <>
          <div className="mt-1.5 text-[24px] font-semibold leading-8 tracking-tight text-ink tabular-nums">
            <AnimatedNumber value={value} format={format} />
          </div>
          {sub && <div className="mt-0.5 truncate text-[12px] text-ink-muted">{sub}</div>}
        </>
      )}
    </Card>
  );
}
