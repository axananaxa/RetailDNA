import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, FlaskConical, Lightbulb, SlidersHorizontal, ArrowRight } from "lucide-react";
import type { Recommendation } from "@/types/api";
import { useT } from "@/i18n";
import { fmtPcs, fmtMoney, fmtMoneyCompact, fmtNumber, fmtProb, fmtQty, fmtKg } from "@/utils/format";
import { RiskBadge } from "@/components/RiskBadge";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { GroupIcon } from "@/components/GroupIcon";
import { ApiTextNote, HelpTip } from "@/components/HelpTip";
import { Tooltip } from "@/components/ui/tooltip";
import { EmptyState } from "@/components/States";
import { arr } from "@/utils/data";
import { cn } from "@/utils/cn";
import { dlCategory, dlGroup, dlLocality, dlType } from "@/i18n/data";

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

function Row({ r, i, showOutlet, showProduct, showRep, compact }: { r: Recommendation; i: number } & Omit<RecommendationListProps, "items">) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const drivers = arr<string>(r.drivers);
  return (
    <div className={cn("border-b border-line last:border-0", open && "bg-subtle")}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="grid w-full grid-cols-[24px_minmax(0,1fr)_auto_20px] items-center gap-3 px-5 py-3 text-left transition-colors duration-150 hover:bg-subtle focus-visible:bg-primary-subtle focus-visible:outline-none md:grid-cols-[24px_minmax(0,1fr)_84px_96px_112px_20px] xl:grid-cols-[24px_minmax(0,1.5fr)_88px_100px_92px_64px_112px_20px]"
      >
        <span className="text-[12px] font-medium tabular-nums text-ink-muted">{r.rank > 0 ? r.rank : i + 1}</span>
        <div className="flex min-w-0 items-center gap-3">
          <GroupIcon group={r.group} className="hidden sm:inline-flex" />
          <div className="min-w-0">
          {showProduct && (
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[14px] font-medium text-ink" title={r.sku_name}>{r.sku_name}</span>
              <CategoryChip code={r.category} label={dlCategory(r.category_label)} />
            </div>
          )}
          <div className={cn("flex min-w-0 items-center gap-1.5 truncate", showProduct ? "text-[12.5px] text-ink-muted" : "text-[14px] font-medium text-ink")}>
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
        <ChevronDown className={cn("h-4 w-4 justify-self-end text-ink-faint transition-transform duration-200", open && "rotate-180")} aria-hidden />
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
            <div className="grid grid-cols-1 gap-4 px-5 pb-5 pt-1 lg:grid-cols-[1.3fr_1fr] md:pl-[56px]">
              <div className="space-y-3">
                <section className="rounded-lg border border-primary/25 bg-primary-subtle p-4">
                  <h4 className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] font-semibold text-primary-strong">
                    <Lightbulb className="h-4 w-4" aria-hidden /> {t("recs.whyShort")}
                    <ApiTextNote className="ml-auto" />
                  </h4>
                  <p className="mt-1.5 text-[13.5px] leading-[21px] text-ink">{r.reason || "—"}</p>
                </section>
                {drivers.length > 0 && (
                  <section>
                    <h4 className="text-[13px] font-semibold text-ink">{t("recs.whyFactors")}</h4>
                    <ul className="mt-1.5 space-y-1.5">
                      {drivers.map((d, k) => (
                        <li key={k} className="flex gap-2 text-[13px] leading-5 text-ink-soft">
                          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                          {d}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link to={`/forecast?outlet_id=${encodeURIComponent(r.outlet_id)}&sku_id=${encodeURIComponent(r.sku_id)}`} className={buttonClass("secondary", "sm")}>
                    <FlaskConical className="h-3.5 w-3.5" aria-hidden /> {t("recs.openForecast")}
                  </Link>
                  <Link to={`/simulator?outlet_id=${encodeURIComponent(r.outlet_id)}&sku_ids=${encodeURIComponent(r.sku_id)}`} className={buttonClass("secondary", "sm")}>
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden /> {t("recs.openSimulator")}
                  </Link>
                  {showOutlet && (
                    <Link to={`/outlets/${encodeURIComponent(r.outlet_id)}`} className={buttonClass("tertiary", "sm")}>
                      {t("outlet.titlePrefix")} {r.outlet_id} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                  )}
                  {showProduct && (
                    <Link to={`/products/${encodeURIComponent(r.sku_id)}`} className={buttonClass("tertiary", "sm")}>
                      {r.sku_id} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                  )}
                </div>
              </div>
              <section className="self-start rounded-lg border border-line bg-surface p-4">
                <h4 className="text-[13px] font-semibold text-ink">{t("recs.keyNumbers")}</h4>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-[12.5px]">
                  <div>
                    <dt className="text-ink-muted">{t("kind.forecast")}</dt>
                    <dd className="mt-0.5 text-[15px] font-semibold tabular-nums text-forecast-strong">
                      {fmtQty(r.units)} <span className="text-[12px] font-normal text-ink-muted">{t("forecast.unitsAxis")}</span>
                    </dd>
                    <dd className="tabular-nums text-ink-muted">{fmtMoney(r.amount_kzt)} {t("common.perMonth")}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">{t("common.risk")}</dt>
                    <dd className="mt-1">
                      <RiskBadge risk={r.risk} />
                    </dd>
                    <dd className="mt-1 tabular-nums text-ink-muted">
                      {t("recs.pPackShort")} <HelpTip term="pPack" />: {r.p_pack == null ? "—" : fmtProb(r.p_pack)}
                    </dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-0.5 text-ink-muted">
                      {t("common.minPack")} <HelpTip term="minPack" />
                    </dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-ink">
                      {fmtPcs(r.min_pack)} · {fmtMoney(r.min_pack * r.price_kzt)}
                    </dd>
                    <dd className="mt-1">
                      <span className="sr-only">{t("recs.packs2m")}: </span>
                      <PacksMeter packs={r.packs_2m} />
                      <span className="block text-ink-muted">{t("recs.packs2mLong")}</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-0.5 text-ink-muted">
                      {t("recs.expectedValue")} <HelpTip term="expectedValue" />
                    </dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-ink">{fmtMoney(r.expected_value_kzt)}</dd>
                  </div>
                  <div className="col-span-2 border-t border-line pt-3 text-ink-muted">
                    {t("common.category")}: <span className="font-medium text-ink-soft">{r.category}</span>
                    {dlCategory(r.category_label) ? ` · ${dlCategory(r.category_label)}` : ""} · {t("common.price")} {fmtMoney(r.price_kzt)} · {fmtKg(r.kg)} {t("common.perMonth")}
                  </div>
                </dl>
              </section>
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
      <div className="grid grid-cols-[24px_minmax(0,1fr)_auto_20px] items-center gap-3 border-y border-line bg-subtle px-5 py-2.5 text-[12px] font-medium text-ink-muted md:grid-cols-[24px_minmax(0,1fr)_84px_96px_112px_20px] xl:grid-cols-[24px_minmax(0,1.5fr)_88px_100px_92px_64px_112px_20px]">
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
      {rows.map((r, i) => (
        <Row key={`${r.outlet_id}-${r.sku_id}-${i}`} r={r} i={startIndex + i} showOutlet={showOutlet} showProduct={showProduct} showRep={showRep} compact={compact} />
      ))}
    </div>
  );
}
