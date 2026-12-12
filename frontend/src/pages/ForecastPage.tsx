import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import type { EChartsOption } from "echarts";
import { CheckCircle2, FlaskConical, Info, Loader2, PackageCheck, Scale, Sparkles, Store, Wallet } from "lucide-react";
import { useForecast, useProducts } from "@/hooks/queries";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { EChart } from "@/components/charts/EChart";
import { hBarOption } from "@/components/charts/builders";
import { axisCommon, baseTooltip, chartColors, groupColor, legendCommon } from "@/components/charts/theme";
import { OutletCombobox } from "@/features/outlets/OutletCombobox";
import { DriverList, IntervalBar, PackGauge, ProbabilityRing } from "@/features/forecast/ForecastWidgets";
import { fmtDate, fmtKg, fmtMoney, fmtMonth, fmtNumber, fmtQty } from "@/utils/format";
import { arr, num } from "@/utils/data";
import type { Forecast, ForecastHistoryPoint, ProductRow } from "@/types/api";

function validationUnits(v: Forecast["validation_actual"]): number | null {
  if (v == null) return null;
  if (typeof v === "number") return v;
  if (typeof v === "object") return num((v as Record<string, unknown>).units) ?? num((v as Record<string, unknown>).actual);
  return null;
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="flex items-center gap-1.5 text-[12px] text-ink-muted">
        <span className="text-ink-faint">{icon}</span>
        {label}
      </div>
      <div className="mt-1 text-[18px] font-semibold tabular-nums text-ink">{value}</div>
      {sub && <div className="text-[11.5px] text-ink-faint">{sub}</div>}
    </div>
  );
}

function ForecastResult({ f, fetching }: { f: Forecast; fetching: boolean }) {
  const t = useT();
  const pred = f.prediction;
  const ev = f.evidence;
  const history = arr<ForecastHistoryPoint>(f.history);
  const similar = arr<NonNullable<typeof ev>["similar_outlets"][number]>(ev?.similar_outlets);
  const valUnits = validationUnits(f.validation_actual);
  const stocked = f.status === "stocked";

  const evidenceOpt = useMemo(() => {
    const rows: { name: string; v: number | null; color: string }[] = [
      { name: t("forecast.categoryMedian", { cat: ev?.category ?? "" }), v: num(ev?.category_median), color: chartColors.historicalLight },
      { name: t("forecast.sameTypeMedian"), v: num(ev?.same_type_median), color: chartColors.historicalLight },
      { name: t("forecast.stockedPeersMedian"), v: num(ev?.stocked_peers_median), color: chartColors.historicalLight },
    ];
    if (pred) rows.push({ name: t("kind.forecast"), v: pred.units, color: chartColors.forecast });
    if (valUnits !== null) rows.push({ name: t("forecast.validation"), v: valUnits, color: chartColors.scenario });
    if (stocked && f.current) rows.push({ name: t("kind.historical"), v: f.current.units, color: chartColors.historical });
    const opt = hBarOption(
      rows.map((r) => r.name),
      [{ name: t("common.units"), data: rows.map((r) => r.v), color: chartColors.historicalLight, format: (v) => `${fmtQty(v)} шт` }],
      { valueFormat: (v) => fmtQty(v), labelWidth: 170 },
    );
    (opt.series as { data: unknown[] }[])[0].data = rows.map((r) => ({ value: r.v, itemStyle: { color: r.color } }));
    return opt;
  }, [ev, pred, valUnits, stocked, f.current, t]);

  const historyOpt = useMemo<EChartsOption>(
    () => ({
      grid: { left: 4, right: 8, top: 34, bottom: 4, containLabel: true },
      legend: { ...legendCommon, top: 0, left: 0 },
      tooltip: { ...baseTooltip },
      xAxis: { type: "category", data: history.map((h) => h.month), ...axisCommon, splitLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, formatter: (v: string) => fmtMonth(v) } },
      yAxis: [
        { type: "value", ...axisCommon, axisLine: { show: false } },
        { type: "value", ...axisCommon, axisLine: { show: false }, splitLine: { show: false } },
      ],
      series: [
        {
          name: t("forecast.historyOutlet"),
          type: "bar",
          data: history.map((h) => h.outlet_units),
          barMaxWidth: 22,
          itemStyle: { color: chartColors.historical, borderRadius: [3, 3, 0, 0] },
        },
        {
          name: `${t("forecast.historyGroup")} (${f.product?.group ?? ""})`,
          type: "line",
          yAxisIndex: 1,
          data: history.map((h) => h.group_units),
          smooth: 0.3,
          symbolSize: 5,
          lineStyle: { width: 2, color: groupColor(f.product?.group ?? "") },
          itemStyle: { color: groupColor(f.product?.group ?? "") },
        },
      ],
    }),
    [history, f.product?.group, t],
  );

  return (
    <div className={fetching ? "opacity-70 transition-opacity" : "transition-opacity"}>
      <Card className="mb-4 flex flex-wrap items-center gap-3 px-5 py-3.5">
        <Store className="h-4 w-4 text-ink-faint" />
        <Link to={`/outlets/${encodeURIComponent(f.outlet.outlet_id)}`} className="link text-[14px]">
          {f.outlet.outlet_id}
        </Link>
        <span className="text-[13px] text-ink-muted">
          {f.outlet.type} · {f.outlet.locality}
        </span>
        <span className="text-ink-faint">×</span>
        <Link to={`/products/${encodeURIComponent(f.product.sku_id)}`} className="link text-[14px]">
          {f.product.name}
        </Link>
        <Badge tone="outline">{f.product.group}</Badge>
        <div className="ml-auto flex items-center gap-2">
          <StatusBadge status={f.status} />
          {ev?.category && (
            <Tooltip content={ev.category_label}>
              <Badge tone={ev.category === "KA" ? "secondary" : "primary"} className="font-semibold">
                {t("common.category")} {ev.category}
              </Badge>
            </Tooltip>
          )}
          {pred && <RiskBadge risk={pred.risk} />}
        </div>
      </Card>

      {stocked && (
        <Card className="mb-4 border-historical/20 bg-historical-soft/50 p-5">
          <div className="flex flex-wrap items-start gap-6">
            <div className="flex items-start gap-3">
              <span className="rounded-lg bg-surface p-2 text-historical shadow-card">
                <PackageCheck className="h-5 w-5" />
              </span>
              <div>
                <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                  {t("forecast.stockedTitle")} <KindBadge kind="historical" />
                </div>
                <p className="mt-0.5 max-w-xl text-[12.5px] text-ink-soft">{t("forecast.stockedText")}</p>
              </div>
            </div>
            {f.current && (
              <div className="flex flex-wrap gap-6">
                <div>
                  <div className="stat-label">{t("forecast.currentUnits")}</div>
                  <div className="text-[24px] font-semibold tabular-nums text-ink">
                    <AnimatedNumber value={f.current.units} format={(n) => fmtQty(n)} /> <span className="text-[14px] text-ink-muted">шт</span>
                  </div>
                </div>
                <div>
                  <div className="stat-label">{t("forecast.currentAmount")}</div>
                  <div className="text-[24px] font-semibold tabular-nums text-ink">
                    <AnimatedNumber value={f.current.amount_kzt} format={fmtMoney} />
                  </div>
                </div>
                <div>
                  <div className="stat-label">{t("common.nShipments")}</div>
                  <div className="text-[24px] font-semibold tabular-nums text-ink">{fmtNumber(f.current.n_shipments)}</div>
                  <div className="text-[11.5px] text-ink-muted">
                    {t("common.lastShipment")}: {fmtDate(f.current.last_shipment)}
                  </div>
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {pred ? (
        <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
          <Card className="relative overflow-hidden">
            <span className="absolute inset-y-0 left-0 w-[3px] bg-primary" />
            <CardHeader title={t("forecast.predicted")} subtitle={t("kind.forecastHint")} actions={<KindBadge kind="forecast" />} />
            <CardBody>
              <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
                <div className="text-[52px] font-semibold leading-none tracking-tight text-primary-strong tabular-nums">
                  <AnimatedNumber value={pred.units} format={(n) => fmtQty(n)} />
                  <span className="ml-2 text-[18px] font-medium text-ink-muted">шт/мес</span>
                </div>
                {valUnits !== null && (
                  <Tooltip content={t("forecast.validationHint")}>
                    <div className="mb-1 rounded-lg border border-scenario/30 bg-scenario-soft px-3 py-1.5">
                      <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-scenario">
                        <CheckCircle2 className="h-3.5 w-3.5" /> {t("forecast.validation")}
                      </div>
                      <div className="text-[18px] font-semibold tabular-nums text-ink">{fmtQty(valUnits)} шт</div>
                    </div>
                  </Tooltip>
                )}
              </div>
              <div className="mt-2 text-[12.5px] text-ink-muted">{t("forecast.interval")}</div>
              <IntervalBar low={pred.low} point={pred.units} high={pred.high} scaleMax={valUnits ?? undefined} />
              <div className="mt-4 grid grid-cols-2 gap-3 2xl:grid-cols-4">
                <Stat icon={<Wallet className="h-3.5 w-3.5" />} label={t("forecast.valueMonth")} value={<AnimatedNumber value={pred.amount_kzt} format={fmtMoney} />} sub={`${fmtMoney(f.product.price_kzt)} × ${fmtQty(pred.units)}`} />
                <Stat icon={<Scale className="h-3.5 w-3.5" />} label={t("forecast.kgMonth")} value={fmtKg(pred.kg)} />
                <Stat icon={<PackageCheck className="h-3.5 w-3.5" />} label={t("common.minPack")} value={`${fmtNumber(pred.min_pack)} шт`} sub={fmtMoney(pred.min_pack * f.product.price_kzt)} />
                {pred.expected_value_kzt != null && (
                  <Tooltip content={t("forecast.expectedValueHint")}>
                    <div>
                      <Stat icon={<Sparkles className="h-3.5 w-3.5" />} label={t("forecast.expectedValue")} value={fmtMoney(pred.expected_value_kzt)} />
                    </div>
                  </Tooltip>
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
                  <Tooltip content={t("forecast.pPackHint")}>
                    <div className="flex flex-col items-center">
                      <ProbabilityRing p={pred.p_pack} />
                      <div className="mt-1 text-[11.5px] text-ink-muted">{t("forecast.pPack")}</div>
                    </div>
                  </Tooltip>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title={t("forecast.riskReasons")} actions={<RiskBadge risk={pred.risk} />} />
              <CardBody>
                {arr<string>(pred.risk_reasons).length ? (
                  <ul className="space-y-1.5">
                    {arr<string>(pred.risk_reasons).map((r, i) => (
                      <li key={i} className="flex gap-2 text-[13px] text-ink-soft">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-faint" />
                        {r}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-[12.5px] text-ink-muted">—</div>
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

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("forecast.explanation")} />
          <CardBody>
            {f.explanation?.summary && <p className="mb-2 rounded-lg bg-canvas p-3 text-[13px] leading-5 text-ink">{f.explanation.summary}</p>}
            <DriverList drivers={arr(f.explanation?.drivers)} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("forecast.evidence")} subtitle={ev?.category_label} />
          <CardBody>
            <EChart option={evidenceOpt} height={190} />
            {similar.length > 0 && (
              <>
                <div className="mb-1.5 mt-3 text-[12px] font-medium text-ink-muted">{t("forecast.similarOutlets")}</div>
                <div className="flex flex-wrap gap-1.5">
                  {similar.map((s) => (
                    <Link
                      key={s.outlet_id}
                      to={`/outlets/${encodeURIComponent(s.outlet_id)}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-[12px] hover:border-primary/40 hover:bg-canvas"
                    >
                      <span className="font-medium text-ink">{s.outlet_id}</span>
                      <span className="text-ink-faint">{s.type}</span>
                      <span className="tabular-nums text-ink-soft">{fmtQty(s.units)} шт</span>
                      <span className="tabular-nums text-ink-faint">· {fmtNumber((s.similarity ?? 0) * 100, 0)}%</span>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title={t("forecast.history")} actions={<KindBadge kind="historical" />} />
        <CardBody>{history.length ? <EChart option={historyOpt} height={240} /> : <EmptyState compact />}</CardBody>
      </Card>
    </div>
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
        .map((p) => ({
          value: p.sku_id,
          label: p.name,
          hint: p.sku_id,
          group: p.group,
          prefix: <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: groupColor(p.group) }} />,
        })),
    [products.data],
  );

  const f = forecast.data;
  const showing = f;

  return (
    <div className="space-y-4">
      <PageHeader title={t("forecast.title")} subtitle={t("forecast.subtitle")} badges={<KindBadge kind="forecast" />} />
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <label className="block">
            <span className="stat-label mb-1 block">{t("common.outlet")}</span>
            <OutletCombobox value={outletId} placeholder={t("common.selectOutlet")} onSelect={(o) => set({ outlet_id: o.outlet_id })} />
          </label>
          <div>
            <span className="stat-label mb-1 block">{t("common.product")}</span>
            <SearchSelect
              options={productOptions}
              value={skuId}
              onChange={(v) => set({ sku_id: v })}
              placeholder={t("common.selectProduct")}
              loading={products.isLoading}
              ariaLabel={t("common.product")}
            />
          </div>
          <div className="flex h-9 items-center gap-2 text-[12px] text-ink-muted">
            {forecast.isFetching && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
          </div>
        </div>
      </Card>

      {!outletId || !skuId ? (
        <Card>
          <EmptyState
            title={t("forecast.pickBoth")}
            text={t("forecast.pickHint")}
            action={<FlaskConical className="h-6 w-6 text-primary" />}
          />
        </Card>
      ) : forecast.isLoading ? (
        <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
          <Skeleton className="h-[300px] rounded-xl" />
          <Skeleton className="h-[300px] rounded-xl" />
        </div>
      ) : forecast.error && !forecast.data ? (
        <Card>
          <ErrorState error={forecast.error} onRetry={() => forecast.refetch()} />
        </Card>
      ) : showing ? (
        <AnimatePresence mode="wait">
          <motion.div
            key={`${showing.outlet?.outlet_id}-${showing.product?.sku_id}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
          >
            <ForecastResult f={showing} fetching={forecast.isFetching} />
          </motion.div>
        </AnimatePresence>
      ) : null}
      <Footnote />
    </div>
  );
}
