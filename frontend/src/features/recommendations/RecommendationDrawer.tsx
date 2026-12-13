import { Link } from "react-router-dom";
import { ArrowRight, FlaskConical, Lightbulb, SlidersHorizontal, Store, Package } from "lucide-react";
import type { Recommendation } from "@/types/api";
import { useT } from "@/i18n";
import { useForecast } from "@/hooks/queries";
import { usePeriods } from "@/hooks/usePeriods";
import { Drawer } from "@/components/ui/dialog";
import { buttonClass } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { RiskBadge } from "@/components/RiskBadge";
import { KindBadge } from "@/components/KindBadge";
import { GroupIcon } from "@/components/GroupIcon";
import { ApiTextNote, HelpTip } from "@/components/HelpTip";
import { dlCategory, dlGroup, dlLocality, dlType } from "@/i18n/data";
import { fmtKg, fmtMoney, fmtPcs, fmtProb, fmtQty } from "@/utils/format";
import { arr } from "@/utils/data";
import { cn } from "@/utils/cn";
import { PacksMeter } from "./RecommendationList";
import { QuantileLine } from "@/features/commercial/QuantileLine";

function Metric({ label, help, children, sub, className }: { label: string; help?: React.ReactNode; children: React.ReactNode; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-lg border border-line bg-surface p-3", className)}>
      <dt className="flex items-center gap-0.5 text-[12px] font-medium text-ink-muted">
        {label}
        {help}
      </dt>
      <dd className="mt-1 text-[16px] font-semibold leading-6 tabular-nums text-ink">{children}</dd>
      {sub && <dd className="mt-0.5 text-[12px] leading-4 text-ink-muted">{sub}</dd>}
    </div>
  );
}

/**
 * Details of one recommended placement (outlet × SKU). All numbers come from the recommendation row;
 * the forecast interval is read from /api/forecast for this exact pair (cached; shown only if present).
 */
export function RecommendationDrawer({
  rec,
  open,
  onOpenChange,
  outletLink = true,
  returnFocusTo,
}: {
  rec: Recommendation | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** false on an outlet page: link to the product page instead of the outlet itself. */
  outletLink?: boolean;
  returnFocusTo?: () => HTMLElement | null | undefined;
}) {
  const t = useT();
  const periods = usePeriods();
  const fc = useForecast(open && rec ? rec.outlet_id : undefined, open && rec ? rec.sku_id : undefined);
  const f = fc.data && rec && fc.data.outlet?.outlet_id === rec.outlet_id && fc.data.product?.sku_id === rec.sku_id ? fc.data : undefined;
  const p = f?.prediction;
  const hasInterval = !!p && Number.isFinite(p.low) && Number.isFinite(p.high) && p.high > p.low;

  if (!rec) return null;
  const r = rec;
  const drivers = arr<string>(r.drivers);
  const enc = encodeURIComponent;

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      returnFocusTo={returnFocusTo}
      eyebrow={t("recs.drawerEyebrow")}
      title={r.sku_name || r.sku_id}
      description={
        <span className="flex flex-wrap items-center gap-x-1.5">
          <span className="font-medium text-ink-soft">SKU {r.sku_id}</span>
          <span aria-hidden>·</span>
          <span>
            {t("common.outlet")} <span className="font-medium text-ink-soft">{r.outlet_id}</span>
          </span>
          {r.outlet_type && (
            <span>
              · {dlType(r.outlet_type)}
              {r.locality ? ` · ${dlLocality(r.locality)}` : ""}
            </span>
          )}
        </span>
      }
      leading={<GroupIcon group={r.group} />}
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Link to={`/forecast?outlet_id=${enc(r.outlet_id)}&sku_id=${enc(r.sku_id)}`} className={buttonClass("primary", "lg", "col-span-2 h-11")}>
            <FlaskConical className="h-4 w-4" aria-hidden /> {t("recs.drawerForecast")}
          </Link>
          <Link to={`/simulator?outlet_id=${enc(r.outlet_id)}&sku_ids=${enc(r.sku_id)}`} className={buttonClass("secondary", "lg", "h-auto min-h-11 whitespace-normal py-2 text-center leading-5")}>
            <SlidersHorizontal className="h-4 w-4 max-sm:hidden" aria-hidden /> {t("recs.drawerWhatIf")}
          </Link>
          {outletLink ? (
            <Link to={`/outlets/${enc(r.outlet_id)}`} className={buttonClass("secondary", "lg", "h-auto min-h-11 whitespace-normal py-2 text-center leading-5")}>
              <Store className="h-4 w-4 max-sm:hidden" aria-hidden /> {t("recs.drawerOutlet")}
            </Link>
          ) : (
            <Link to={`/products/${enc(r.sku_id)}`} className={buttonClass("secondary", "lg", "h-auto min-h-11 whitespace-normal py-2 text-center leading-5")}>
              <Package className="h-4 w-4 max-sm:hidden" aria-hidden /> {t("recs.drawerProduct")}
            </Link>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <RiskBadge risk={r.risk} />
          {r.category && (
            <Badge tone={r.category === "KA" ? "slate" : "neutral"} className="h-6">
              {t("common.category")} {r.category}
              {dlCategory(r.category_label) ? ` · ${dlCategory(r.category_label)}` : ""}
            </Badge>
          )}
          {r.group && <Badge tone="outline" className="h-6">{dlGroup(r.group)}</Badge>}
          {r.is_new_outlet && <Badge tone="primary" className="h-6">{t("common.newOutlet")}</Badge>}
          <KindBadge kind="forecast" className="ml-auto" />
        </div>

        <dl className="grid grid-cols-2 gap-2.5">
          <Metric
            label={t("recs.drawerUnits")}
            sub={periods.forecast ? t("recs.drawerAvgOf", { period: periods.forecast }) : undefined}
            className="border-forecast/25 bg-forecast-soft/40"
          >
            <span className="text-forecast-strong">{fmtQty(r.units)}</span> <span className="text-[13px] font-normal text-ink-muted">{t("common.unitsShort")}</span>
          </Metric>
          <Metric label={t("recs.drawerAmount")} sub={`${fmtKg(r.kg)} ${t("common.perMonth")}`}>
            <span className="whitespace-nowrap">{fmtMoney(r.amount_kzt)}</span>
          </Metric>
          <Metric label={t("recs.drawerInterval")} help={<HelpTip term="interval" />} className="col-span-2">
            {fc.isLoading ? (
              <Skeleton className="mt-1 h-5 w-40" />
            ) : hasInterval ? (
              <>
                {fmtQty(p!.low)} – {fmtQty(p!.high)} <span className="text-[13px] font-normal text-ink-muted">{t("common.unitsShort")}</span>
              </>
            ) : (
              <span className="text-[13px] font-normal text-ink-muted">{t("recs.drawerNoInterval")}</span>
            )}
            <QuantileLine q={r} unit={t("common.unitsShort")} />
          </Metric>
          <Metric label={t("common.minPack")} help={<HelpTip term="minPack" />} sub={
              <>
                {t("recs.drawerPackCost")}: <span className="whitespace-nowrap">{fmtMoney(r.min_pack * r.price_kzt)}</span>
              </>
            }>
            {fmtPcs(r.min_pack)}
          </Metric>
          <Metric label={t("recs.pPackShort")} help={<HelpTip term="pPack" />} sub={
              <span className="mt-1 block">
                <PacksMeter packs={r.packs_2m} />
                <span className="mt-0.5 block">{t("recs.packs2mLong")}</span>
              </span>
            }>
            {r.p_pack == null ? "—" : fmtProb(r.p_pack)}
          </Metric>
        </dl>

        <section className="rounded-lg border border-primary/25 bg-primary-subtle p-4">
          <h3 className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13.5px] font-semibold text-primary-strong">
            <Lightbulb className="h-4 w-4" aria-hidden /> {t("recs.whyShort")}
            <ApiTextNote className="ml-auto" />
          </h3>
          <p className="mt-1.5 text-[13.5px] leading-[21px] text-ink">{r.reason || "—"}</p>
        </section>

        {drivers.length > 0 && (
          <section>
            <h3 className="text-[13.5px] font-semibold text-ink">{t("recs.whyFactors")}</h3>
            <ul className="mt-2 space-y-2">
              {drivers.map((d, k) => (
                <li key={k} className="flex gap-2 text-[13px] leading-5 text-ink-soft">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                  {d}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-lg border border-line bg-subtle p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="flex items-center gap-0.5 text-[13.5px] font-semibold text-ink">
              {t("recs.expectedValue")} <HelpTip term="expectedValue" />
            </h3>
            <span className="text-[16px] font-semibold tabular-nums text-ink">{fmtMoney(r.expected_value_kzt)}</span>
          </div>
          <p className="mt-1.5 text-[12.5px] leading-[18px] text-ink-muted">{t("recs.drawerEvNote")}</p>
        </section>

        <p className="text-[12.5px] text-ink-muted">
          {t("common.price")} {fmtMoney(r.price_kzt)}
          {r.rep_name ? ` · ${t("common.rep")}: ${r.rep_name}` : ""}
          {" · "}
          <Link to={`/products/${enc(r.sku_id)}`} className="link">
            {t("recs.drawerProduct")} <ArrowRight className="inline h-3 w-3" aria-hidden />
          </Link>
        </p>
      </div>
    </Drawer>
  );
}
