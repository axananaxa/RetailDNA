import type { RiskCounts } from "@/types/api";
import { useT } from "@/i18n";
import { Tooltip } from "@/components/ui/tooltip";
import { fmtNumber } from "@/utils/format";

/** Compact low/medium/high stacked bar with counts. */
export function RiskSplit({ risk, showLegend = true }: { risk: RiskCounts | null | undefined; showLegend?: boolean }) {
  const t = useT();
  // No risk object at all → "no data"; a real distribution with zero items → "0".
  if (!risk || [risk.low, risk.medium, risk.high].every((v) => typeof v !== "number")) {
    return <span className="text-[12px] text-ink-muted">{t("common.noData")}</span>;
  }
  // A single missing level inside an existing object counts as 0 items of that level.
  const r = { low: risk.low ?? 0, medium: risk.medium ?? 0, high: risk.high ?? 0 };
  const total = r.low + r.medium + r.high;
  if (!total) return <span className="text-[12px] tabular-nums text-ink-muted">0</span>;
  const seg = (k: keyof typeof r, cls: string) =>
    r[k] > 0 ? (
      <Tooltip content={`${t(`risk.${k}`)}: ${fmtNumber(r[k])}`}>
        <div className={cls} style={{ width: `${(r[k] / total) * 100}%` }} />
      </Tooltip>
    ) : null;
  return (
    <div>
      <div className="flex h-2 w-full gap-px overflow-hidden rounded-full bg-ink/[0.06]" role="img" aria-label={`${t("risk.low")} ${r.low}, ${t("risk.medium")} ${r.medium}, ${t("risk.high")} ${r.high}`}>
        {seg("low", "h-full bg-success")}
        {seg("medium", "h-full bg-warning")}
        {seg("high", "h-full bg-danger")}
      </div>
      {showLegend && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] tabular-nums text-ink-muted">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-success" aria-hidden />{t("risk.low")} <b className="font-semibold text-ink-soft">{fmtNumber(r.low)}</b></span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-warning" aria-hidden />{t("risk.medium")} <b className="font-semibold text-ink-soft">{fmtNumber(r.medium)}</b></span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-danger" aria-hidden />{t("risk.high")} <b className="font-semibold text-ink-soft">{fmtNumber(r.high)}</b></span>
        </div>
      )}
    </div>
  );
}
