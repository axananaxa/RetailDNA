import { useT } from "@/i18n";
import type { QuantileFields } from "@/types/commercial";
import { fmtQty } from "@/utils/format";
import { KindBadge } from "@/components/KindBadge";

/**
 * P10–P90 range (+ P50) from the commercial interval model. Shown NEXT to the point forecast — never instead of it.
 * Rendered only when both P10 and P90 are present.
 */
export function QuantileLine({ q, unit, className }: { q: QuantileFields | null | undefined; unit: string; className?: string }) {
  const t = useT();
  if (!q || q.p10_units == null || q.p90_units == null) return null;
  return (
    <div className={className ?? "mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] tabular-nums text-ink-soft"} data-quantiles>
      <span className="font-medium text-ink">{t("com.rangeP10P90")}:</span>
      <span>
        {fmtQty(q.p10_units)} – {fmtQty(q.p90_units)} {unit}
      </span>
      {q.p50_units != null && (
        <span className="text-ink-muted">
          · {t("com.median")} {fmtQty(q.p50_units)}
        </span>
      )}
      <KindBadge kind="forecast" withHint={false} />
    </div>
  );
}
