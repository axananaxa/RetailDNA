import { Link } from "react-router-dom";
import { BrainCircuit } from "lucide-react";
import type { ModelSummary } from "@/types/api";
import { useT } from "@/i18n";
import { fmtPct, fmtRatio, isNum } from "@/utils/format";
import { Tooltip } from "@/components/ui/tooltip";

/** Compact model quality indicator (logMAE vs baseline), links to /model. */
export function ModelQualityChip({ model }: { model: ModelSummary | null | undefined }) {
  const t = useT();
  if (!model || !isNum(model.logmae)) return null;
  const better = isNum(model.baseline_logmae) && model.baseline_logmae > 0 ? 1 - model.logmae / model.baseline_logmae : null;
  const hint = [
    `WAPE: ${fmtPct(model.wape)}`,
    `${t("model.within30")}: ${fmtPct(model.within30)}`,
    isNum(model.ratio_x) ? `${t("model.ratio")}: ×${fmtRatio(model.ratio_x)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Tooltip content={hint}>
      <Link
        to="/model"
        className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[12px] text-ink-soft shadow-card hover:border-primary/40 hover:text-ink"
      >
        <BrainCircuit className="h-3.5 w-3.5 text-primary" />
        <span className="tabular-nums">
          {t("overview.modelChip", { model: fmtRatio(model.logmae), baseline: fmtRatio(model.baseline_logmae) })}
        </span>
        {better !== null && better > 0 && (
          <span className="rounded bg-primary-soft px-1 text-[11px] font-medium text-primary-strong">−{fmtPct(better, 0)}</span>
        )}
      </Link>
    </Tooltip>
  );
}
