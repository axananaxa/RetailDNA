import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, FlaskConical, SlidersHorizontal, Star, Sparkles } from "lucide-react";
import type { Recommendation } from "@/types/api";
import { useT } from "@/i18n";
import { fmtMoney, fmtMoneyCompact, fmtNumber, fmtPct, fmtQty, fmtKg } from "@/utils/format";
import { RiskBadge } from "@/components/RiskBadge";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { EmptyState } from "@/components/States";
import { arr } from "@/utils/data";
import { cn } from "@/utils/cn";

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
  const tone = code === "KA" ? "secondary" : code <= "B" ? "primary" : code <= "D" ? "neutral" : "outline";
  return (
    <Tooltip content={label || undefined}>
      <Badge tone={tone} className="font-semibold">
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
      <div className="relative h-1.5 w-12 overflow-hidden rounded-full bg-ink/[0.07]">
        <div className={cn("absolute inset-y-0 left-0 rounded-full", ok ? "bg-primary" : "bg-risk-medium")} style={{ width: `${pct * 100}%` }} />
        <div className="absolute inset-y-0 left-1/2 w-px bg-ink/30" />
      </div>
      <span className={cn("tabular-nums text-[12px]", ok ? "text-ink" : "text-risk-medium")}>{v === null ? "—" : fmtNumber(v, 1)}</span>
    </div>
  );
}

function Row({ r, i, showOutlet, showProduct, showRep, compact }: { r: Recommendation; i: number } & Omit<RecommendationListProps, "items">) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const drivers = arr<string>(r.drivers);
  return (
    <div className={cn("border-b border-line last:border-0", open && "bg-canvas/60")}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="grid w-full grid-cols-[28px_minmax(0,1.6fr)_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-primary-soft/30 md:grid-cols-[28px_minmax(0,1.5fr)_88px_96px_84px_76px_80px_24px]"
      >
        <span className="text-[12px] font-medium tabular-nums text-ink-faint">{r.rank > 0 ? r.rank : i + 1}</span>
        <div className="min-w-0">
          {showProduct && (
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[13px] font-medium text-ink">{r.sku_name}</span>
              <CategoryChip code={r.category} label={r.category_label} />
            </div>
          )}
          <div className={cn("flex min-w-0 items-center gap-1.5 truncate", showProduct ? "text-[12px] text-ink-muted" : "text-[13px] font-medium text-ink")}>
            {showOutlet && (
              <>
                <span className={cn(showProduct ? "text-ink-soft" : "text-ink")}>{r.outlet_id}</span>
                <span className="truncate text-ink-muted">· {r.outlet_type}{r.locality ? ` · ${r.locality}` : ""}</span>
                {r.is_new_outlet && <Badge tone="secondary">{t("common.newOutlet")}</Badge>}
              </>
            )}
            {!showOutlet && <span className="truncate">{r.group}</span>}
            {!showProduct && <CategoryChip code={r.category} label={r.category_label} />}
            {showRep && r.rep_name && <span className="truncate text-ink-faint">· {r.rep_name}</span>}
          </div>
          {!compact && <div className="mt-0.5 hidden truncate text-[12px] text-ink-muted lg:block">{r.reason}</div>}
        </div>
        <span className="hidden text-right text-[13px] tabular-nums text-ink md:block">
          {fmtQty(r.units)} <span className="text-ink-faint">шт</span>
        </span>
        <span className="text-right text-[13px] font-medium tabular-nums text-primary-strong">{fmtMoneyCompact(r.amount_kzt)}</span>
        <span className="hidden md:block">
          <PacksMeter packs={r.packs_2m} />
        </span>
        <span className="hidden text-right text-[12.5px] tabular-nums text-ink-soft md:block">{r.p_pack == null ? "—" : fmtPct(r.p_pack, 0)}</span>
        <span className="hidden md:block">
          <RiskBadge risk={r.risk} />
        </span>
        <ChevronDown className={cn("h-4 w-4 justify-self-end text-ink-faint transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="grid gap-4 px-4 pb-4 pl-[56px] pt-1 md:grid-cols-[1.4fr_1fr]">
              <div>
                <div className="flex items-start gap-2 text-[13px] text-ink">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>{r.reason || "—"}</span>
                </div>
                {drivers.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {drivers.map((d, k) => (
                      <li key={k} className="flex gap-2 text-[12.5px] text-ink-soft">
                        <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-ink-faint" />
                        {d}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    to={`/forecast?outlet_id=${encodeURIComponent(r.outlet_id)}&sku_id=${encodeURIComponent(r.sku_id)}`}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2.5 text-[12px] font-medium text-ink hover:bg-canvas"
                  >
                    <FlaskConical className="h-3.5 w-3.5" /> {t("nav.forecast")}
                  </Link>
                  <Link
                    to={`/simulator?outlet_id=${encodeURIComponent(r.outlet_id)}&sku_ids=${encodeURIComponent(r.sku_id)}`}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2.5 text-[12px] font-medium text-ink hover:bg-canvas"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" /> {t("nav.simulator")}
                  </Link>
                  {showOutlet && (
                    <Link
                      to={`/outlets/${encodeURIComponent(r.outlet_id)}`}
                      className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-ink-soft hover:text-ink"
                    >
                      {t("outlet.titlePrefix")} {r.outlet_id} →
                    </Link>
                  )}
                  {showProduct && (
                    <Link
                      to={`/products/${encodeURIComponent(r.sku_id)}`}
                      className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-ink-soft hover:text-ink"
                    >
                      {r.sku_id} →
                    </Link>
                  )}
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 self-start rounded-lg border border-line bg-surface p-3 text-[12px]">
                <dt className="text-ink-muted">{t("common.units")}</dt>
                <dd className="text-right tabular-nums">{fmtQty(r.units)} шт/мес</dd>
                <dt className="text-ink-muted">{t("common.amount")}</dt>
                <dd className="text-right tabular-nums">{fmtMoney(r.amount_kzt)}</dd>
                <dt className="text-ink-muted">{t("common.kg")}</dt>
                <dd className="text-right tabular-nums">{fmtKg(r.kg)}</dd>
                <dt className="text-ink-muted">{t("common.price")}</dt>
                <dd className="text-right tabular-nums">{fmtMoney(r.price_kzt)}</dd>
                <dt className="text-ink-muted">{t("common.minPack")}</dt>
                <dd className="text-right tabular-nums">{fmtNumber(r.min_pack)} шт</dd>
                <dt className="text-ink-muted">{t("recs.expectedValue")}</dt>
                <dd className="text-right tabular-nums">{fmtMoney(r.expected_value_kzt)}</dd>
                <dt className="text-ink-muted">{t("common.category")}</dt>
                <dd className="truncate text-right">{r.category} {r.category_label ? `· ${r.category_label}` : ""}</dd>
                <dt className="text-ink-muted md:hidden">{t("common.risk")}</dt>
                <dd className="text-right md:hidden">
                  <RiskBadge risk={r.risk} />
                </dd>
              </dl>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function RecommendationList({ items, showOutlet = true, showProduct = true, showRep = false, compact = false, empty, startIndex = 0 }: RecommendationListProps) {
  const t = useT();
  const rows = arr<Recommendation>(items);
  if (!rows.length) return <>{empty ?? <EmptyState title={t("outlet.noRecs")} compact />}</>;
  return (
    <div>
      <div className="grid grid-cols-[28px_minmax(0,1.6fr)_minmax(0,1fr)_auto] items-center gap-3 border-b border-line bg-canvas/70 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted md:grid-cols-[28px_minmax(0,1.5fr)_88px_96px_84px_76px_80px_24px]">
        <span>
          <Star className="h-3 w-3" />
        </span>
        <span>{showProduct ? t("common.product") : t("common.outlet")}</span>
        <span className="hidden text-right md:block">{t("common.unitsShort")}{t("common.perMonthShort")}</span>
        <span className="flex items-center justify-end gap-1">
          ₸{t("common.perMonthShort")}
        </span>
        <span className="hidden md:block">{t("recs.packs2m")}</span>
        <span className="hidden text-right md:block">P(≥1)</span>
        <span className="hidden md:flex md:items-center md:gap-1">{t("common.risk")}</span>
        <span className="hidden md:block" />
      </div>
      {rows.map((r, i) => (
        <Row key={`${r.outlet_id}-${r.sku_id}-${i}`} r={r} i={startIndex + i} showOutlet={showOutlet} showProduct={showProduct} showRep={showRep} compact={compact} />
      ))}
    </div>
  );
}
