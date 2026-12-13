import { useMemo, useState } from "react";
import { ApiTextNote, HelpTip } from "@/components/HelpTip";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import type { EChartsOption } from "echarts";
import { CheckCircle2, ChevronRight, FlaskConical, Info, Lightbulb, Loader2, PackageCheck, Scale, Scale3D, Sparkles, Store, Wallet } from "lucide-react";
import { useForecast, useModel, useProducts } from "@/hooks/queries";
import { useUrlParams } from "@/hooks/useUrlParams";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { KindBadge } from "@/components/KindBadge";
import { RiskBadge } from "@/components/RiskBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { SearchSelect, type SearchOption } from "@/components/SearchSelect";
import { EmptyState, ErrorState } from "@/components/States";
import { Footnote } from "@/components/Footnote";
import { Callout } from "@/components/Callout";
import { GroupIcon, GroupDot } from "@/components/GroupIcon";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { EChart } from "@/components/charts/EChart";
import { hBarOption, tipHead, tipRow } from "@/components/charts/builders";
import { axisCommon, axisName, baseTooltip, chartColors } from "@/components/charts/theme";
import { OutletCombobox } from "@/features/outlets/OutletCombobox";
import { DriverList, IntervalBar, PackGauge, ProbabilityRing, type IntervalMarker } from "@/features/forecast/ForecastWidgets";
import { fmtDate, fmtKg, fmtMoney, fmtMonth, fmtNumber, fmtPcs, fmtQty } from "@/utils/format";
import { arr, num } from "@/utils/data";
import type { Forecast, ForecastHistoryPoint, ModelLargestError, ProductRow } from "@/types/api";
import { dlCategory, dlGroup, dlLocality, dlType } from "@/i18n/data";
import { usePeriods } from "@/hooks/usePeriods";
import { ChartExpand } from "@/components/charts/ChartExpand";
import { useExplainedByLgbmPart } from "@/hooks/useExplainScope";
import { QuantileLine } from "@/features/commercial/QuantileLine";

function validationUnits(v: Forecast["validation_actual"]): number | null {
  if (v == null) return null;
  if (typeof v === "number") return v;
  if (typeof v === "object") return num((v as Record<string, unknown>).units) ?? num((v as Record<string, unknown>).actual);
  return null;
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: React.ReactNode; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line p-3.5">
      <div className="flex items-center gap-1.5 text-[12px] text-ink-muted">
        <span className="text-ink-muted" aria-hidden>
          {icon}
        </span>
        {label}
      </div>
      <div className="mt-1 text-[18px] font-bold tabular-nums text-ink">{value}</div>
      {sub && <div className="text-[12px] text-ink-muted">{sub}</div>}
    </div>
  );
}

/* ---------- History of the product group at this outlet (actual shipments only) ---------- */
const swatch = (color: string) =>
  `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${color};margin-right:6px"></span>`;

/**
 * Only real monthly history is drawn as a time series. The forecast is ONE average-per-month value
 * for the forecast period and is shown separately (no artificial monthly forecast points).
 */
function useHistoryOption(f: Forecast) {
  const t = useT();
  const history = arr<ForecastHistoryPoint>(f.history);
  const group = f.product?.group ?? "";
  return useMemo<EChartsOption | null>(() => {
    if (!history.length) return null;
    const name = t("forecast.seriesHistory", { group: dlGroup(group) });
    return {
      grid: { left: 4, right: 12, top: 30, bottom: 4, containLabel: true },
      tooltip: {
        ...baseTooltip,
        formatter: (ps: unknown) => {
          const i = (ps as { dataIndex: number }[])[0]?.dataIndex ?? 0;
          const h = history[i];
          if (!h) return "";
          return (
            tipHead(fmtMonth(h.month, "full")) +
            tipRow(swatch(chartColors.history), name, fmtPcs(h.group_units)) +
            tipRow(swatch(chartColors.mutedFill), t("forecast.historyOutlet"), fmtPcs(h.outlet_units))
          );
        },
      },
      xAxis: {
        type: "category",
        data: history.map((h) => h.month),
        boundaryGap: false,
        ...axisCommon,
        splitLine: { show: false },
        axisLabel: { ...axisCommon.axisLabel, formatter: (v: string) => fmtMonth(v), hideOverlap: true },
      },
      yAxis: {
        type: "value",
        min: 0,
        ...axisCommon,
        ...axisName(t("forecast.unitsAxis")),
        axisLine: { show: false },
        axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => fmtNumber(v) },
      },
      series: [
        {
          name,
          type: "line",
          data: history.map((h) => h.group_units),
          smooth: 0.25,
          symbol: "circle",
          symbolSize: 6,
          lineStyle: { width: 2.5, color: chartColors.history },
          itemStyle: { color: chartColors.history, borderColor: "#fff", borderWidth: 1.5 },
          areaStyle: { color: `${chartColors.history}1F` },
        },
      ],
    };
  }, [history, group, t]);
}

/** Honest out-of-fold prediction for a validation pair, if the model report lists it (largest errors). */
function useOofFor(f: Forecast) {
  const isVal = f.status === "validation";
  const model = useModel(isVal);
  const hit = isVal
    ? arr<ModelLargestError>(model.data?.largest_errors).find((e) => e.outlet_id === f.outlet.outlet_id && e.sku_id === f.product.sku_id)
    : undefined;
  return { isVal, oof: hit ? hit.pred : null, loading: isVal && model.isLoading };
}

function ForecastResult({ f, fetching }: { f: Forecast; fetching: boolean }) {
  const t = useT();
  const lgbmPart = useExplainedByLgbmPart();
  const pred = f.prediction;
  const ev = f.evidence;
  const similar = arr<NonNullable<typeof ev>["similar_outlets"][number]>(ev?.similar_outlets);
  const valUnits = validationUnits(f.validation_actual);
  const stocked = f.status === "stocked";
  const historyOpt = useHistoryOption(f);
  // Secondary explanations are expanded on wide screens, collapsed on phones.
  const [wide] = useState(() => typeof window === "undefined" || window.matchMedia("(min-width: 768px)").matches);
  const { isVal, oof, loading: oofLoading } = useOofFor(f);
  const { placement, forecast: period } = usePeriods();
  const markers: IntervalMarker[] = [];
  if (valUnits !== null) markers.push({ value: valUnits, label: `${t("forecast.validation")}: ${fmtQty(valUnits)} ${t("forecast.unitsAxis")}`, dot: "bg-scenario", text: "text-scenario" });
  if (oof !== null) markers.push({ value: oof, label: `${t("forecast.oofLabel")}: ${fmtQty(oof)} ${t("forecast.unitsAxis")}`, dot: "bg-ink-soft", text: "text-ink-soft", shape: "line" });
  if (stocked && f.current) markers.push({ value: f.current.units, label: `${t("forecast.seriesCurrent")}: ${fmtQty(f.current.units)} ${t("forecast.unitsAxis")}`, dot: "bg-primary", text: "text-primary-strong", shape: "line" });

  const evidenceOpt = useMemo(() => {
    const rows: { name: string; v: number | null; color: string }[] = [
      { name: t("forecast.categoryMedian", { cat: ev?.category ?? "" }), v: num(ev?.category_median), color: chartColors.baseline },
      { name: t("forecast.sameTypeMedian"), v: num(ev?.same_type_median), color: chartColors.baseline },
      { name: t("forecast.stockedPeersMedian"), v: num(ev?.stocked_peers_median), color: chartColors.baseline },
    ];
    if (pred) rows.push({ name: t("kind.forecast"), v: pred.units, color: chartColors.forecast });
    if (valUnits !== null) rows.push({ name: t("forecast.validation"), v: valUnits, color: chartColors.scenario });
    if (stocked && f.current) rows.push({ name: t("kind.historical"), v: f.current.units, color: chartColors.history });
    const opt = hBarOption(
      rows.map((r) => r.name),
      [{ name: t("common.units"), data: rows.map((r) => r.v), color: chartColors.baseline, format: (v) => fmtPcs(v) }],
      { valueFormat: (v) => fmtQty(v), labelWidth: 180, showValues: true },
    );
    (opt.series as { data: unknown[] }[])[0].data = rows.map((r) => ({ value: r.v, itemStyle: { color: r.color } }));
    return opt;
  }, [ev, pred, valUnits, stocked, f.current, t]);

  return (
    <div className={fetching ? "space-y-4 opacity-70 transition-opacity sm:space-y-6" : "space-y-4 transition-opacity sm:space-y-6"}>
      {/* Context strip: outlet × product */}
      <Card className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-subtle text-ink-muted ring-1 ring-inset ring-line" aria-hidden>
            <Store className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <Link to={`/outlets/${encodeURIComponent(f.outlet.outlet_id)}`} className="link text-[14px]">
              {f.outlet.outlet_id}
            </Link>
            <div className="truncate text-[12.5px] text-ink-muted">
              {dlType(f.outlet.type)} · {dlLocality(f.outlet.locality)}
            </div>
          </div>
        </div>
        <span className="text-ink-muted" aria-hidden>
          ×
        </span>
        <div className="flex min-w-0 items-center gap-3">
          <GroupIcon group={f.product.group} />
          <div className="min-w-0">
            <Link to={`/products/${encodeURIComponent(f.product.sku_id)}`} className="link text-[14px]">
              {f.product.name}
            </Link>
            <div className="truncate text-[12.5px] text-ink-muted">
              {f.product.sku_id} · {dlGroup(f.product.group)} · {fmtMoney(f.product.price_kzt)}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <StatusBadge status={f.status} />
          {ev?.category && (
            <Tooltip content={dlCategory(ev.category_label)}>
              <Badge tone={ev.category === "KA" ? "slate" : "primary"} className="font-semibold" tabIndex={0}>
                {t("common.category")} {ev.category}
              </Badge>
            </Tooltip>
          )}
          {pred && <RiskBadge risk={pred.risk} />}
        </div>
      </Card>

      {stocked && (
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start gap-6">
            <div className="flex max-w-xl items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-strong" aria-hidden>
                <PackageCheck className="h-5 w-5" />
              </span>
              <div>
                <div className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                  {t("forecast.stockedTitle")} <KindBadge kind="historical" />
                </div>
                <p className="mt-0.5 text-[13px] text-ink-soft">{t("forecast.stockedText")}</p>
              </div>
            </div>
            {f.current && (
              <dl className="flex flex-wrap gap-8">
                <div>
                  <dt className="stat-label">{t("forecast.currentUnits")}</dt>
                  <dd className="text-[24px] font-bold tabular-nums text-ink">
                    <AnimatedNumber value={f.current.units} format={(n) => fmtQty(n)} /> <span className="text-[14px] font-medium text-ink-muted">{t("common.unitsShort")}</span>
                  </dd>
                </div>
                <div>
                  <dt className="stat-label">{t("forecast.currentAmount")}</dt>
                  <dd className="text-[24px] font-bold tabular-nums text-ink">
                    <AnimatedNumber value={f.current.amount_kzt} format={fmtMoney} />
                  </dd>
                </div>
                <div>
                  <dt className="stat-label">{t("common.nShipments")}</dt>
                  <dd className="text-[24px] font-bold tabular-nums text-ink">{fmtNumber(f.current.n_shipments)}</dd>
                  <dd className="text-[12px] text-ink-muted">
                    {t("common.lastShipment")}: {fmtDate(f.current.last_shipment)}
                  </dd>
                </div>
              </dl>
            )}
          </div>
        </Card>
      )}

      {pred ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_1fr]">
          <Card>
            <CardHeader
              title={isVal ? t("forecast.predictedFinal") : t("forecast.predicted")}
              subtitle={period ? t("forecast.avgFor", { period }) : t("kind.forecastHint")}
              actions={<KindBadge kind="forecast" />}
            />
            <CardBody>
              <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
                <div className="text-[48px] font-bold leading-none tracking-[-0.02em] text-forecast-strong tabular-nums">
                  <AnimatedNumber value={pred.units} format={(n) => fmtQty(n)} />
                </div>
                <div className="pb-1 text-[16px] font-medium text-ink-muted">{t("forecast.unitsAxis")}</div>
              </div>
              <details className="group mt-2" open={wide}>
                <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded text-[12.5px] font-medium text-forecast-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-hover [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="h-3.5 w-3.5 transition-transform duration-150 group-open:rotate-90" aria-hidden />
                  {t("common.howToRead")}
                </summary>
                <p className="mt-1.5 max-w-xl text-[13px] leading-5 text-ink-muted">{t("forecast.singleValueNote", { placement })}</p>
              </details>
              <div className="mt-4 flex items-center gap-1 text-[12.5px] font-medium text-ink-soft">
                {t("forecast.interval")} <HelpTip term="interval" />
              </div>
              <IntervalBar low={pred.low} point={pred.units} high={pred.high} markers={markers} unit={t("forecast.unitsAxis")} />
              <QuantileLine q={pred} unit={t("forecast.unitsAxis")} />
              {isVal && (
                <Callout
                  tone="info"
                  className="mt-4"
                  title={
                    <span className="inline-flex items-center gap-1">
                      {t("forecast.valNoteTitle")} <HelpTip term="oof" />
                    </span>
                  }
                >
                  {t("forecast.valNoteText")}{" "}
                  {oof !== null
                    ? t("forecast.valNoteOof", { oof: fmtNumber(oof, 2) })
                    : oofLoading
                      ? t("common.loading")
                      : t("forecast.valNoteNoOof")}{" "}
                  <Link to="/model?tab=errors" className="font-medium text-forecast-strong underline underline-offset-2 hover:text-ink">
                    {t("forecast.valNoteLink")}
                  </Link>
                </Callout>
              )}
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                <Stat
                  icon={<Wallet className="h-3.5 w-3.5" />}
                  label={t("forecast.valueMonth")}
                  value={fmtMoney(pred.amount_kzt)}
                  sub={t("forecast.amountFormula", { price: fmtMoney(f.product.price_kzt), units: fmtNumber(pred.units, 2, 2) })}
                />
                <Stat icon={<Scale className="h-3.5 w-3.5" />} label={t("forecast.kgMonth")} value={fmtKg(pred.kg)} />
                <Stat
                  icon={<PackageCheck className="h-3.5 w-3.5" />}
                  label={
                    <>
                      {t("common.minPack")} <HelpTip term="minPack" />
                    </>
                  }
                  value={fmtPcs(pred.min_pack)}
                  sub={`${fmtNumber(pred.min_pack)} × ${fmtMoney(f.product.price_kzt)} = ${fmtMoney(pred.min_pack * f.product.price_kzt)}`}
                />
                {pred.expected_value_kzt != null && (
                  <Stat icon={<Sparkles className="h-3.5 w-3.5" />} label={
                      <>
                        {t("forecast.expectedValue")} <HelpTip term="expectedValue" />
                      </>
                    }
                    value={fmtMoney(pred.expected_value_kzt)} sub={t("forecast.expectedValueHint")} />
                )}
              </div>
            </CardBody>
          </Card>

          <div className="grid gap-4">
            <Card>
              <CardHeader title={t("forecast.packsTitle")} subtitle={t("forecast.packsText", { packs: fmtNumber(pred.packs_2m, 1), pack: fmtNumber(pred.min_pack) })} />
              <CardBody className="flex flex-wrap items-center gap-6">
                <div className="min-w-[220px] flex-1">
                  <PackGauge packs={pred.packs_2m} minPack={pred.min_pack} />
                </div>
                {pred.p_pack != null && (
                  <div className="flex flex-col items-center">
                    <ProbabilityRing p={pred.p_pack} />
                    <div className="mt-1 max-w-[160px] text-center text-[12px] text-ink-muted">
                      {t("forecast.pPack")} <HelpTip term="pPack" />
                    </div>
                  </div>
                )}
              </CardBody>
              {pred.p_pack != null && <div className="border-t border-line px-5 py-3 text-[12px] leading-[18px] text-ink-muted sm:px-6">{t("forecast.pPackHint")}</div>}
            </Card>
            <Card>
              <CardHeader title={t("forecast.riskReasons")} actions={<><ApiTextNote /><RiskBadge risk={pred.risk} /></>} />
              <CardBody>
                {arr<string>(pred.risk_reasons).length ? (
                  <ul className="space-y-2">
                    {arr<string>(pred.risk_reasons).map((r, i) => (
                      <li key={i} className="flex gap-2 text-[13.5px] leading-5 text-ink-soft">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden />
                        {r}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-[13px] text-ink-muted">—</div>
                )}
              </CardBody>
            </Card>
          </div>
        </div>
      ) : (
        !stocked && (
          <Card>
            <EmptyState title={t("forecast.noPrediction")} />
          </Card>
        )
      )}

      <Card>
        <CardHeader
          title={t("forecast.historyTitle")}
          subtitle={t("forecast.historySubtitle", { group: dlGroup(f.product.group) })}
          actions={
            <>
              <KindBadge kind="historical" />
              <ChartExpand
                title={t("forecast.historyTitle")}
                subtitle={t("forecast.historySubtitle", { group: dlGroup(f.product.group) })}
                option={historyOpt}
                toolbar={<KindBadge kind="historical" />}
                note={t("forecast.historyNote")}
              />
            </>
          }
        />
        <CardBody>
          {historyOpt ? <EChart option={historyOpt} height={280} ariaLabel={t("forecast.historyTitle")} /> : <EmptyState compact />}
          <p className="mt-3 text-[12.5px] leading-5 text-ink-muted">{t("forecast.historyNote")}</p>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("forecast.explanation")} icon={<Lightbulb className="h-4 w-4" />} actions={<ApiTextNote />} />
          <CardBody>
            {f.explanation?.summary && (
              <p className="mb-3 rounded-lg border border-primary/25 bg-primary-subtle p-3.5 text-[13.5px] leading-5 text-ink">{f.explanation.summary}</p>
            )}
            <DriverList drivers={arr(f.explanation?.drivers)} />
            {lgbmPart && <p className="mt-3 text-[12px] leading-4 text-ink-muted">{t("model.lgbmPartNote")}</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("forecast.evidence")} subtitle={dlCategory(ev?.category_label)} icon={<Scale3D className="h-4 w-4" />} />
          <CardBody>
            <EChart option={evidenceOpt} height={200} ariaLabel={t("forecast.evidence")} />
            {similar.length > 0 && (
              <>
                <div className="mb-2 mt-4 text-[12.5px] font-medium text-ink-soft">{t("forecast.similarOutlets")}</div>
                <div className="flex flex-wrap gap-2">
                  {similar.map((s) => (
                    <Link
                      key={s.outlet_id}
                      to={`/outlets/${encodeURIComponent(s.outlet_id)}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-[12.5px] transition-colors hover:border-line-strong hover:bg-subtle"
                    >
                      <span className="font-medium text-ink">{s.outlet_id}</span>
                      <span className="text-ink-muted">{dlType(s.type)}</span>
                      <span className="tabular-nums text-ink-soft">{fmtPcs(s.units)}</span>
                      <span className="tabular-nums text-ink-muted">· {typeof s.similarity === "number" ? `${fmtNumber(s.similarity * 100, 0)}%` : "—"}</span>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Steps({ outletChosen, productChosen }: { outletChosen: boolean; productChosen: boolean }) {
  const t = useT();
  const steps = [
    { label: t("forecast.step1"), done: outletChosen },
    { label: t("forecast.step2"), done: productChosen },
    { label: t("forecast.step3"), done: false },
  ];
  return (
    <ol className="mx-auto grid max-w-3xl gap-3 sm:grid-cols-3">
      {steps.map((s, i) => (
        <li key={i} className="flex items-start gap-3 rounded-lg border border-line bg-surface p-4">
          <span
            className={
              s.done
                ? "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-success text-white"
                : "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[13px] font-semibold text-primary-strong"
            }
            aria-hidden
          >
            {s.done ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
          </span>
          <span className="text-[13.5px] leading-5 text-ink-soft">{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

export default function ForecastPage() {
  const t = useT();
  const { get, set } = useUrlParams();
  const outletId = get("outlet_id");
  const skuId = get("sku_id");
  const products = useProducts();
  const forecast = useForecast(outletId || undefined, skuId || undefined);

  const productOptions: SearchOption[] = useMemo(
    () =>
      [...arr<ProductRow>(products.data)]
        .sort((a, b) => a.group.localeCompare(b.group, "ru") || a.sku_id.localeCompare(b.sku_id, "ru", { numeric: true }))
        .map((p) => ({ value: p.sku_id, label: p.name, hint: p.sku_id, group: dlGroup(p.group), prefix: <GroupDot group={p.group} /> })),
    [products.data],
  );

  // Show a forecast only if it belongs to the selected pair (defensive: never render another pair's numbers).
  const f = forecast.data && forecast.data.outlet?.outlet_id === outletId && forecast.data.product?.sku_id === skuId ? forecast.data : undefined;

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader title={t("forecast.title")} subtitle={t("forecast.subtitle")} badges={<KindBadge kind="forecast" />} />
      <Card className="p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <div>
            <span className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">{t("common.outlet")}</span>
            <OutletCombobox value={outletId} placeholder={t("common.selectOutlet")} ariaLabel={t("common.outlet")} onSelect={(o) => set({ outlet_id: o.outlet_id })} />
          </div>
          <div>
            <span className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">{t("common.product")}</span>
            <SearchSelect
              options={productOptions}
              value={skuId}
              onChange={(v) => set({ sku_id: v })}
              placeholder={t("common.selectProduct")}
              loading={products.isLoading}
              ariaLabel={t("common.product")}
            />
          </div>
          <div className="flex h-9 items-center gap-2 text-[12.5px] text-ink-muted" aria-live="polite">
            {forecast.isFetching && (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-forecast" aria-hidden /> {t("common.loading")}
              </>
            )}
          </div>
        </div>
      </Card>

      {!outletId || !skuId ? (
        <Card className="px-5 py-10">
          <div className="mx-auto mb-6 flex max-w-lg flex-col items-center text-center">
            <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-forecast-soft text-forecast-strong" aria-hidden>
              <FlaskConical className="h-5 w-5" />
            </span>
            <div className="text-[16px] font-semibold text-ink">{t("forecast.pickBoth")}</div>
            <div className="mt-1 text-[13px] text-ink-muted">{t("forecast.pickHint")}</div>
          </div>
          <Steps outletChosen={!!outletId} productChosen={!!skuId} />
        </Card>
      ) : forecast.isLoading || (forecast.isFetching && !f) ? (
        <div className="space-y-4">
          <Skeleton className="h-[72px] rounded-xl" />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_1fr]">
            <Skeleton className="h-[320px] rounded-xl" />
            <Skeleton className="h-[320px] rounded-xl" />
          </div>
        </div>
      ) : forecast.error && !forecast.data ? (
        <Card>
          <ErrorState error={forecast.error} onRetry={() => forecast.refetch()} />
        </Card>
      ) : f ? (
        <AnimatePresence mode="wait">
          <motion.div
            key={`${f.outlet?.outlet_id}-${f.product?.sku_id}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <ForecastResult f={f} fetching={forecast.isFetching} />
          </motion.div>
        </AnimatePresence>
      ) : null}
      {f && (
        <Callout tone="info">
          {t("kind.forecastHint")}.
          <Link to="/model" className="ml-1 inline-flex items-center font-medium text-forecast-strong hover:text-ink">
            {t("overview.openModel")} <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </Callout>
      )}
      <Footnote />
    </div>
  );
}
