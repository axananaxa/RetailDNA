import type { RiskCounts } from "@/types/api";
import { useT } from "@/i18n";
import { Tooltip } from "@/components/ui/tooltip";
import { fmtNumber } from "@/utils/format";

/** Compact low/medium/high stacked bar with counts. */
export function RiskSplit({ risk, showLegend = true }: { risk: RiskCounts | null | undefined; showLegend?: boolean }) {
  const t = useT();
  const r = { low: risk?.low ?? 0, medium: risk?.medium ?? 0, high: risk?.high ?? 0 };
  const total = r.low + r.medium + r.high;
  if (!total) return <span className="text-[12px] text-ink-faint">—</span>;
  const seg = (k: keyof typeof r, cls: string) =>
    r[k] > 0 ? (
      <Tooltip content={`${t(`risk.${k}`)}: ${fmtNumber(r[k])}`}>
        <div className={cls} style={{ width: `${(r[k] / total) * 100}%` }} />
      </Tooltip>
    ) : null;
  return (
    <div>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-ink/[0.06]">
        {seg("low", "h-full bg-risk-low")}
        {seg("medium", "h-full bg-risk-medium")}
        {seg("high", "h-full bg-risk-high")}
      </div>
      {showLegend && (
        <div className="mt-1.5 flex gap-3 text-[11.5px] tabular-nums text-ink-muted">
          <span className="text-risk-low">● {fmtNumber(r.low)}</span>
          <span className="text-risk-medium">● {fmtNumber(r.medium)}</span>
          <span className="text-risk-high">● {fmtNumber(r.high)}</span>
        </div>
      )}
    </div>
  );
}
