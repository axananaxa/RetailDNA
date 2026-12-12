import type { ProductStatus } from "@/types/api";
import { useT, type TKey } from "@/i18n";
import { Badge, type BadgeTone } from "./ui/badge";

export const STATUS_TONE: Record<string, BadgeTone> = {
  current: "historical",
  do_not_sell: "high",
  verify: "medium",
  recommended: "primary",
  opportunity: "secondary",
  not_recommended: "neutral",
  validation: "scenario",
  stocked: "historical",
  eligible: "secondary",
  new: "primary",
};

/** Fill/border colors for the product matrix cells. */
export const STATUS_CELL: Record<string, string> = {
  current: "bg-historical-soft border-historical/25 text-historical",
  do_not_sell: "bg-risk-high-soft border-risk-high/30 text-risk-high",
  verify: "bg-risk-medium-soft border-risk-medium/30 text-risk-medium",
  recommended: "bg-primary-soft border-primary/40 text-primary-strong",
  opportunity: "bg-secondary-soft border-secondary/30 text-secondary",
  not_recommended: "bg-surface border-line text-ink-faint",
  validation: "bg-scenario-soft border-scenario/30 text-scenario",
};

export const STATUS_ORDER: ProductStatus[] = ["current", "recommended", "opportunity", "verify", "do_not_sell", "validation", "not_recommended"];

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useT();
  const known = status in STATUS_TONE;
  return (
    <Badge tone={STATUS_TONE[status] ?? "neutral"} className={className}>
      {known ? t(`status.${status}` as TKey) : status}
    </Badge>
  );
}
