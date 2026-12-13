import { Ban, CheckCircle2, Minus, PackageCheck, PackageSearch, PlusCircle, TrendingUp, type LucideIcon } from "lucide-react";
import type { ProductStatus } from "@/types/api";
import { useT, type TKey } from "@/i18n";
import { Badge, type BadgeTone } from "./ui/badge";

/**
 * Plan / product statuses. Color carries meaning:
 *  new placement → green (opportunity), already shipping → neutral, verify → amber warning,
 *  do-not-sell → red, possible but not top → blue (forecast-based), validation → violet.
 */
export const STATUS_TONE: Record<string, BadgeTone> = {
  current: "slate",
  stocked: "slate",
  recommended: "success",
  new: "success",
  opportunity: "forecast",
  eligible: "forecast",
  verify: "warning",
  do_not_sell: "danger",
  not_recommended: "outline",
  validation: "scenario",
};

export const STATUS_ICON: Record<string, LucideIcon> = {
  current: PackageCheck,
  stocked: PackageCheck,
  recommended: PlusCircle,
  new: PlusCircle,
  opportunity: TrendingUp,
  eligible: TrendingUp,
  verify: PackageSearch,
  do_not_sell: Ban,
  not_recommended: Minus,
  validation: CheckCircle2,
};

/** Fill/border colors for the product matrix cells. */
export const STATUS_CELL: Record<string, string> = {
  current: "bg-subtle border-line-strong text-ink-soft",
  recommended: "bg-success-soft border-success/40 text-success-strong",
  opportunity: "bg-forecast-soft border-forecast/30 text-forecast-strong",
  verify: "bg-warning-soft border-warning/40 text-warning-strong",
  do_not_sell: "bg-danger-soft border-danger/30 text-danger-strong",
  not_recommended: "bg-surface border-line text-ink-faint",
  validation: "bg-scenario-soft border-scenario/30 text-scenario",
};

export const STATUS_ORDER: ProductStatus[] = ["current", "recommended", "opportunity", "verify", "do_not_sell", "validation", "not_recommended"];

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useT();
  const known = status in STATUS_TONE;
  const Icon = STATUS_ICON[status];
  return (
    <Badge tone={STATUS_TONE[status] ?? "neutral"} className={className}>
      {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
      {known ? t(`status.${status}` as TKey) : status}
    </Badge>
  );
}
