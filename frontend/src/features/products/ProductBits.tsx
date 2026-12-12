import { useT } from "@/i18n";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { fmtNumber, fmtPct, fmtRatio } from "@/utils/format";

export function CoverageBar({ value }: { value: number | null | undefined }) {
  const v = typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-ink/[0.07]" aria-hidden>
        <div className="h-full rounded-full bg-primary" style={{ width: `${v * 100}%` }} />
      </div>
      <span className="w-11 text-right tabular-nums">{fmtPct(value, 0)}</span>
    </div>
  );
}

export function QualityChip({ logmae, n }: { logmae: number | null | undefined; n?: number | null }) {
  const t = useT();
  if (typeof logmae !== "number" || !Number.isFinite(logmae)) return <span className="text-ink-muted">—</span>;
  const tone = logmae <= 0.45 ? "low" : logmae <= 0.7 ? "medium" : "high";
  return (
    <Tooltip content={t("products.qualityHint", { n: typeof n === "number" ? fmtNumber(n) : "—" })}>
      <Badge tone={tone} className="tabular-nums" tabIndex={0}>
        {fmtRatio(logmae)}
      </Badge>
    </Tooltip>
  );
}
