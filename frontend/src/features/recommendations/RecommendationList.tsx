import { useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { Recommendation } from "@/types/api";
import { useT } from "@/i18n";
import { fmtMoneyCompact, fmtNumber, fmtProb, fmtQty } from "@/utils/format";
import { RiskBadge } from "@/components/RiskBadge";
import { Badge } from "@/components/ui/badge";
import { GroupIcon } from "@/components/GroupIcon";
import { HelpTip } from "@/components/HelpTip";
import { Tooltip } from "@/components/ui/tooltip";
import { EmptyState } from "@/components/States";
import { arr } from "@/utils/data";
import { cn } from "@/utils/cn";
import { dlCategory, dlGroup, dlLocality, dlType } from "@/i18n/data";
import { RecommendationDrawer } from "./RecommendationDrawer";

export interface RecommendationListProps {
  items: Recommendation[];
  showOutlet?: boolean;
  showProduct?: boolean;
  showRep?: boolean;
  compact?: boolean;
  empty?: React.ReactNode;
  /** Index offset for display when paginated. */
  startIndex?: number;
}

function CategoryChip({ code, label }: { code: string; label: string }) {
  if (!code) return null;
  const tone = code === "KA" ? "slate" : code <= "B" ? "primary" : code <= "D" ? "neutral" : "outline";
  return (
    <Tooltip content={label || undefined}>
      <Badge tone={tone} className="h-5 px-1.5 font-semibold" tabIndex={label ? 0 : undefined}>
        {code}
      </Badge>
    </Tooltip>
  );
}

export function PacksMeter({ packs }: { packs: number | null | undefined }) {
  const v = typeof packs === "number" && Number.isFinite(packs) ? packs : null;
  const pct = v === null ? 0 : Math.min(1, v / 2);
  const ok = v !== null && v >= 1;
  return (
    <div className="flex items-center gap-1.5">
      <div className="relative h-1.5 w-12 overflow-hidden rounded-full bg-ink/[0.07]" aria-hidden>
        <div className={cn("absolute inset-y-0 left-0 rounded-full", ok ? "bg-success" : "bg-warning")} style={{ width: `${pct * 100}%` }} />
        <div className="absolute inset-y-0 left-1/2 w-px bg-ink/40" />
      </div>
      <span className={cn("tabular-nums text-[12.5px]", ok ? "text-ink" : "font-medium text-warning-strong")}>{v === null ? "—" : fmtNumber(v, 1)}</span>
    </div>
  );
}

function Row({
  r,
  i,
  active,
  onOpen,
  showOutlet,
  showProduct,
  showRep,
  compact,
}: { r: Recommendation; i: number; active: boolean; onOpen: (el: HTMLElement) => void } & Omit<RecommendationListProps, "items">) {
  const t = useT();
  return (
    <div className={cn("border-b border-line last:border-0", active && "bg-primary-subtle/60")}>
      <button
        type="button"
        onClick={(e) => onOpen(e.currentTarget)}
        aria-haspopup="dialog"
        data-rec-row={`${r.outlet_id}:${r.sku_id}`}
        className="grid min-h-[56px] w-full grid-cols-[24px_minmax(0,1fr)_auto_20px] items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-subtle focus-visible:bg-primary-subtle focus-visible:outline-none sm:px-5 md:grid-cols-[24px_minmax(0,1fr)_84px_96px_112px_20px] xl:grid-cols-[24px_minmax(0,1.5fr)_88px_100px_92px_64px_112px_20px]"
      >
        <span className="text-[12px] font-medium tabular-nums text-ink-muted">{r.rank > 0 ? r.rank : i + 1}</span>
        <div className="flex min-w-0 items-center gap-3">
          <GroupIcon group={r.group} className="hidden sm:inline-flex" />
          <div className="min-w-0">
          {showProduct && (
            <div className="flex min-w-0 items-start gap-1.5 md:items-center">
              {/* Phones: up to 2 lines so similar names with different pack sizes stay distinguishable */}
              <span className="line-clamp-2 text-[14px] font-medium leading-5 text-ink md:truncate" title={r.sku_name}>{r.sku_name}</span>
              <CategoryChip code={r.category} label={dlCategory(r.category_label)} />
            </div>
          )}
          <div className={cn("flex min-w-0 items-center gap-1.5 truncate", showProduct ? "text-[12.5px] text-ink-muted" : "text-[14px] font-medium text-ink")}>
            {showProduct && <span className="shrink-0 text-ink-soft md:hidden">{r.sku_id} ·</span>}
            {showOutlet && (
              <>
                <span className={cn(showProduct ? "text-ink-soft" : "text-ink")}>{r.outlet_id}</span>
                <span className="truncate text-ink-muted">· {dlType(r.outlet_type)}{r.locality ? ` · ${dlLocality(r.locality)}` : ""}</span>
                {r.is_new_outlet && <Badge tone="primary" className="h-5">{t("common.newOutlet")}</Badge>}
              </>
            )}
            {!showOutlet && <span className="truncate">{dlGroup(r.group)}</span>}
            {!showProduct && <CategoryChip code={r.category} label={dlCategory(r.category_label)} />}
            {showRep && r.rep_name && <span className="truncate text-ink-muted">· {r.rep_name}</span>}
          </div>
          {/* Phones: forecast units and risk are hidden as columns — show them under the name */}
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] tabular-nums text-ink-muted md:hidden">
            <span className="font-medium text-forecast-strong">
              {fmtQty(r.units)} {t("common.unitsShort")}
              {t("common.perMonthShort")}
            </span>
            <RiskBadge risk={r.risk} />
          </div>
          {!compact && <div className="mt-0.5 hidden truncate text-[12.5px] text-ink-muted xl:block" title={r.reason}>{r.reason}</div>}
          </div>
        </div>
        <span className="hidden text-right text-[14px] font-semibold tabular-nums text-forecast-strong md:block">
          {fmtQty(r.units)} <span className="text-[12px] font-normal text-ink-muted">{t("common.unitsShort")}</span>
        </span>
        <span className="text-right text-[14px] font-semibold tabular-nums text-ink">{fmtMoneyCompact(r.amount_kzt)}</span>
        <span className="hidden xl:block">
          <PacksMeter packs={r.packs_2m} />
        </span>
        <span className="hidden text-right text-[13px] tabular-nums text-ink-soft xl:block">{r.p_pack == null ? "—" : fmtProb(r.p_pack)}</span>
        <span className="hidden md:block">
          <RiskBadge risk={r.risk} />
        </span>
        <ChevronRight className="h-4 w-4 justify-self-end text-ink-faint" aria-hidden />
        <span className="sr-only">{t("recs.openDetails")}</span>
      </button>
    </div>
  );
}

export function RecommendationList({ items, showOutlet = true, showProduct = true, showRep = false, compact = false, empty, startIndex = 0 }: RecommendationListProps) {
  const t = useT();
  const rows = arr<Recommendation>(items);
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // The row that opened the drawer gets focus back on close (same row, same scroll position).
  const trigger = useRef<HTMLElement | null>(null);
  // Keep the selected pair while its row exists (filters/pages may remove it → drawer closes itself).
  const current = selected ? rows.find((r) => `${r.outlet_id}-${r.sku_id}` === selected) ?? null : null;
  if (!rows.length) return <>{empty ?? <EmptyState title={t("outlet.noRecs")} compact />}</>;
  return (
    <div>
      <div className="grid grid-cols-[24px_minmax(0,1fr)_auto_20px] items-center gap-3 border-y border-line bg-subtle px-4 sm:px-5 py-2.5 text-[12px] font-medium text-ink-muted md:grid-cols-[24px_minmax(0,1fr)_84px_96px_112px_20px] xl:grid-cols-[24px_minmax(0,1.5fr)_88px_100px_92px_64px_112px_20px]">
        <span>{t("common.rank")}</span>
        <span>{showProduct ? t("common.product") : t("common.outlet")}</span>
        <span className="hidden text-right md:block">{t("common.unitsShort")}{t("common.perMonthShort")}</span>
        <span className="flex items-center justify-end gap-1">
          ₸{t("common.perMonthShort")}
        </span>
        <span className="hidden xl:block">{t("recs.packs2m")}</span>
        <span className="hidden items-center justify-end gap-0.5 xl:flex">
          P(≥1) <HelpTip term="pPack" />
        </span>
        <span className="hidden md:flex md:items-center md:gap-1">{t("common.risk")}</span>
        <span aria-hidden />
      </div>
      {rows.map((r, i) => {
        const k = `${r.outlet_id}-${r.sku_id}`;
        return (
          <Row
            key={`${k}-${i}`}
            r={r}
            i={startIndex + i}
            active={open && selected === k}
            onOpen={(el) => {
              trigger.current = el;
              setSelected(k);
              setOpen(true);
            }}
            showOutlet={showOutlet}
            showProduct={showProduct}
            showRep={showRep}
            compact={compact}
          />
        );
      })}
      {/* One drawer per list; the last selected row stays mounted during the close animation. */}
      <RecommendationDrawer rec={current} open={open && !!current} onOpenChange={setOpen} outletLink={showOutlet} returnFocusTo={() => trigger.current} />
    </div>
  );
}
