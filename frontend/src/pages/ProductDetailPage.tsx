import { useMemo, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { useUrlParams } from "@/hooks/useUrlParams";
import { Link, useParams } from "react-router-dom";
import { Ban, FlaskConical, Gauge, Link2, Package, Store, Target, Wallet, Layers } from "lucide-react";
import { useProduct } from "@/hooks/queries";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { KindBadge } from "@/components/KindBadge";
import { Footnote } from "@/components/Footnote";
import { EmptyState, ErrorState } from "@/components/States";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { ChartCard } from "@/components/charts/ChartCard";
import { EChart } from "@/components/charts/EChart";
import { hBarOption } from "@/components/charts/builders";
import { MetricTrendCard } from "@/components/charts/MetricTrendCard";
import { GroupIcon } from "@/components/GroupIcon";
import { buttonClass } from "@/components/ui/button";
import { chartColors } from "@/components/charts/theme";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { RecommendationList } from "@/features/recommendations/RecommendationList";
import { QualityChip } from "@/features/products/ProductBits";
import { fmtCompact, fmtKg, fmtMoney, fmtMoneyCompact, fmtNumber, fmtPct, fmtQty, fmtRatio, fmtUnits, fmtPcs } from "@/utils/format";
import { arr, sortBy } from "@/utils/data";
import type { ProductByType, ProductCategory, ProductMonthly, Recommendation, RelatedProduct } from "@/types/api";
import { dlCategory, dlGroup, dlType } from "@/i18n/data";
import { ApiTextNote, HelpTip } from "@/components/HelpTip";

function Metric({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line p-3.5">
      <div className="text-[12px] text-ink-muted">{label}</div>
      <div className="mt-1 text-[20px] font-bold tabular-nums text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-[12px] text-ink-muted">{hint}</div>}
    </div>
  );
}

const TOP_STEP = 10;
const CAT_ORDER = ["KA", "A", "B", "C", "D", "E", "F"];

export default function ProductDetailPage() {
  const { id = "" } = useParams();
  const t = useT();
  const { data, isLoading, error, refetch } = useProduct(id);

  const monthly = arr<ProductMonthly>(data?.monthly);
  const byType = arr<ProductByType>(data?.by_type);
  const categories = useMemo(
    () => [...arr<ProductCategory>(data?.categories)].sort((a, b) => CAT_ORDER.indexOf(a.code) - CAT_ORDER.indexOf(b.code)),
    [data?.categories],
  );
  const related = sortBy(arr<RelatedProduct>(data?.related), (r) => r.lift);
  const topNew = arr<Recommendation>(data?.top_new_outlets);

  const trendMetrics = useMemo(
    () => [
      { key: "amount", label: t("overview.metricAmount"), values: monthly.map((m) => m.amount_kzt), format: fmtMoney, axisFormat: (v: number) => fmtCompact(v), unit: "₸" },
      { key: "units", label: t("overview.metricUnits"), values: monthly.map((m) => m.units), format: (v: number) => fmtUnits(v), axisFormat: (v: number) => fmtCompact(v), unit: t("common.unitsShort") },
      { key: "outlets", label: t("overview.metricOutlets"), values: monthly.map((m) => m.n_outlets), format: (v: number) => fmtNumber(v), unit: t("overview.nOutlets").toLowerCase() },
    ],
    [monthly, t],
  );
  const typeOpt = useMemo(() => {
    const rows = sortBy(byType, (r) => r.coverage);
    return hBarOption(
      rows.map((r) => dlType(r.type)),
      [{ name: t("product.coverage"), data: rows.map((r) => r.coverage), color: chartColors.history }],
      { valueFormat: (v) => fmtPct(v, 0), showValues: true },
    );
  }, [byType, t]);

  const { get, set } = useUrlParams();
  const tabParam = get("tab");
  const tab = ["analytics", "categories", "top"].includes(tabParam) ? tabParam : "analytics";
  const [showAll, setShowAll] = useState(false);

  if (isLoading) return <PageSkeleton />;
  if (error || !data?.product) {
    return (
      <>
        <PageHeader title={id} back={{ to: "/products", label: t("nav.products") }} />
        <Card>
          <ErrorState error={error ?? new Error(t("common.notFound"))} onRetry={() => refetch()} />
        </Card>
      </>
    );
  }
  const p = data.product;
  const fq = data.forecast_quality;
  const sb = data.selection_bias;
  const maxLift = Math.max(1, ...related.map((r) => r.lift || 0));

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        back={{ to: "/products", label: t("nav.products") }}
        title={p.name}
        subtitle={`${p.sku_id} · ${t("common.price")} ${fmtMoney(p.price_kzt)} · ${t("common.weight")} ${fmtKg(p.weight_kg)} · ${t("common.minPack")} ${fmtPcs(p.min_pack)}`}
        badges={
          <Badge tone="outline">
            <GroupIcon group={p.group} size="sm" className="-ml-1" />
            {dlGroup(p.group)}
          </Badge>
        }
        actions={
          <Link to={`/forecast?sku_id=${encodeURIComponent(p.sku_id)}`} className={buttonClass("secondary")}>
            <FlaskConical className="h-4 w-4" aria-hidden /> {t("nav.forecast")}
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <KpiCard tone="primary" icon={<Store className="h-4 w-4" />} kind="historical" label={t("products.nOutlets")} value={p.n_outlets} format={(n) => fmtNumber(n)} sub={`${t("product.coverage")}: ${fmtPct(p.coverage)}`} />
        <KpiCard icon={<Package className="h-4 w-4" />} kind="historical" label={t("products.colUnits")} value={p.units_month} format={(n) => fmtPcs(n)} sub={`${t("products.avgPerOutlet")}: ${fmtQty(p.avg_units_per_outlet)}`} />
        <KpiCard icon={<Wallet className="h-4 w-4" />} kind="historical" label={t("outlets.colAmount")} value={p.amount_month} format={fmtMoneyCompact} />
        <KpiCard tone="forecast" icon={<Target className="h-4 w-4" />} kind="forecast" label={t("product.potentialOutlets")} value={p.potential_outlets} format={(n) => fmtNumber(n)} />
        <KpiCard tone="forecast" icon={<Wallet className="h-4 w-4" />} kind="forecast" label={t("product.potentialAmount")} value={p.potential_amount} format={fmtMoneyCompact} />
        <KpiCard tone="danger" icon={<Ban className="h-4 w-4" />} label={t("product.dns")} value={p.n_dns} format={(n) => fmtNumber(n)} />
      </div>

      <Tabs value={tab} onValueChange={(v) => set({ tab: v === "analytics" ? null : v })}>
        <TabsList variant="underline" className="grid grid-cols-1 gap-x-2 sm:flex">
          <TabsTrigger value="analytics">{t("product.tabAnalytics")}</TabsTrigger>
          <TabsTrigger value="categories">
            {t("product.categoriesTitle")} <span className="rounded-full bg-ink/[0.06] px-1.5 text-[11.5px] font-semibold tabular-nums text-ink-soft">{categories.length}</span>
          </TabsTrigger>
          <TabsTrigger value="top">
            {t("product.topNewTitle")} <span className="rounded-full bg-ink/[0.06] px-1.5 text-[11.5px] font-semibold tabular-nums text-ink-soft">{topNew.length}</span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="analytics" className="space-y-4">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <MetricTrendCard
            className="xl:col-span-2"
            title={t("product.monthlyTitle")}
            months={monthly.map((m) => m.month)}
            metrics={trendMetrics}
            height={270}
            footer={<Footnote />}
          />
          <Card>
            <CardHeader title={<span className="inline-flex items-center gap-1">{t("product.qualityTitle")} <HelpTip term="logmae" /></span>} subtitle={t("model.lowerBetter")} icon={<Gauge className="h-4 w-4" />} actions={<QualityChip logmae={fq?.logmae} n={fq?.n} />} />
            <CardBody className="grid grid-cols-2 gap-2">
              <Metric label="logMAE" value={fmtRatio(fq?.logmae)} hint={`${t("product.baselineLogmae")}: ${fmtRatio(fq?.baseline_logmae)}`} />
              <Metric label="WAPE" value={fmtPct(fq?.wape, 0)} hint={`n = ${fmtNumber(fq?.n)}`} />
              <Metric label={t("product.bias")} value={fmtRatio(fq?.bias)} />
              <Metric label={t("product.ratio")} value={sb ? `×${fmtRatio(sb.ratio)}` : "—"} hint={t("product.biasTitle")} />
              <div className="col-span-2 rounded-lg bg-subtle p-3.5 text-[12.5px] leading-5 text-ink-soft">
                <div className="mb-1 font-medium text-ink">{t("product.biasTitle")}</div>
                {t("product.biasText")}
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                  <span>
                    {t("product.stockedMedian")}: <b className="text-ink">{fmtPcs(sb?.stocked_median)}</b>
                  </span>
                  <span>
                    {t("product.newMedian")}: <b className="text-forecast-strong">{fmtPcs(sb?.new_median_forecast)}</b>
                  </span>
                </div>
              </div>
            </CardBody>
          </Card>
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <ChartCard title={t("product.byTypeTitle")} subtitle={t("product.byTypeSubtitle")} isEmpty={!byType.length} height={220} actions={<><KindBadge kind="historical" /><KindBadge kind="forecast" /></>}>
            <EChart option={typeOpt} height={Math.max(180, byType.length * 30)} />
            <div className="mt-3 overflow-hidden rounded-lg border border-line">
            <Table>
              <THead>
                <tr>
                  <TH>{t("common.type")}</TH>
                  <TH className="whitespace-normal text-right">{t("product.nOutlets")}</TH>
                  <TH className="whitespace-normal text-right">{t("product.medianUnits")}</TH>
                  <TH className="whitespace-normal text-right">{t("product.forecastMedian")}</TH>
                </tr>
              </THead>
              <TBody>
                {byType.map((r) => (
                  <TR key={r.type}>
                    <TD>{dlType(r.type)}</TD>
                    <TD className="text-right tabular-nums">{fmtNumber(r.n_outlets)}</TD>
                    <TD className="text-right tabular-nums">{fmtQty(r.median_units)}</TD>
                    <TD className="text-right font-medium tabular-nums text-forecast-strong">{fmtQty(r.forecast_median_new)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            </div>
          </ChartCard>
          <Card>
            <CardHeader title={t("product.relatedTitle")} subtitle={t("product.relatedSubtitle")} icon={<Link2 className="h-4 w-4" />} />
            <CardBody>
              {related.length ? (
                <ul className="space-y-1">
                  {related.map((r) => (
                    <li key={r.sku_id}>
                      <Link to={`/products/${encodeURIComponent(r.sku_id)}`} className="grid grid-cols-[1fr_120px_48px] items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-subtle">
                        <span className="min-w-0 truncate text-[13px] text-ink">
                          {r.name} <span className="text-ink-muted">· {r.sku_id}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/[0.07]">
                            <span className="block h-full rounded-full bg-primary" style={{ width: `${((r.lift || 0) / maxLift) * 100}%` }} />
                          </span>
                          <span className="w-10 text-right text-[12px] tabular-nums text-ink">×{fmtRatio(r.lift, 1)}</span>
                        </span>
                        <span className="text-right text-[12px] tabular-nums text-ink-muted">{fmtPct(r.co_share, 0)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState compact />
              )}
            </CardBody>
          </Card>
        </div>
        </TabsContent>
        <TabsContent value="categories">
        <Card>
          <CardHeader title={t("product.categoriesTitle")} subtitle={<>{t("product.categoriesSubtitle")} <ApiTextNote className="ml-1" /></>} icon={<Layers className="h-4 w-4" />} actions={<KindBadge kind="forecast" />} />
          <CardBody>
            {categories.length ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {categories.map((c) => (
                  <div key={c.code} className="flex flex-col rounded-lg border border-line p-4">
                    <div className="flex items-center gap-2">
                      <Badge tone={c.code === "KA" ? "slate" : c.code <= "B" ? "primary" : "neutral"} className="font-bold">
                        {c.code}
                      </Badge>
                      <span className="truncate text-[13px] font-medium text-ink">{dlCategory(c.label)}</span>
                    </div>
                    <p className="mt-1.5 flex-1 text-[12.5px] leading-[18px] text-ink-muted">{c.description}</p>
                    <div className="mt-2 flex items-end justify-between text-[12px]">
                      <div>
                        <div className="text-ink-muted">{t("product.nOutlets")}</div>
                        <div className="font-semibold tabular-nums text-ink">{fmtNumber(c.n_outlets)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-ink-muted">{t("product.medianPotential")}</div>
                        <div className="font-semibold tabular-nums text-forecast-strong">{fmtPcs(c.median_potential)}</div>
                      </div>
                    </div>
                    {(c.p25 != null || c.share_stocked != null || c.top_type) && (
                      <div className="mt-2 space-y-0.5 border-t border-line pt-2 text-[11.5px] text-ink-muted">
                        {c.p25 != null && c.p75 != null && (
                          <div>
                            {t("product.interquartile")}: <span className="tabular-nums text-ink-soft">{fmtQty(c.p25)}–{fmtPcs(c.p75)}</span>
                          </div>
                        )}
                        {c.share_stocked != null && (
                          <div>
                            {t("product.shareStocked")}: <span className="tabular-nums text-ink-soft">{fmtPct(c.share_stocked, 0)}</span>
                          </div>
                        )}
                        {c.top_type && (
                          <div className="truncate">
                            {t("product.topType")}: <span className="text-ink-soft">{c.top_type}</span>
                          </div>
                        )}
                      </div>
                    )}
                    {c.example_outlet && (
                      <Link to={`/outlets/${encodeURIComponent(c.example_outlet)}`} className="mt-3 text-[12.5px] text-ink-muted hover:text-primary-strong">
                        {t("product.example")}: <span className="font-medium text-ink">{c.example_outlet}</span> →
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState compact />
            )}
          </CardBody>
        </Card>
        </TabsContent>
        <TabsContent value="top">
        <Card className="overflow-hidden">
          <CardHeader title={t("product.topNewTitle")} actions={<KindBadge kind="forecast" />} />
          <div className="mt-4">
            <RecommendationList items={showAll ? topNew : topNew.slice(0, TOP_STEP)} showProduct={false} showRep />
              {topNew.length > TOP_STEP && (
                <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-ink-muted sm:px-6">
                  <span className="tabular-nums">{t("product.shownOf", { n: fmtNumber(showAll ? topNew.length : TOP_STEP), total: fmtNumber(topNew.length) })}</span>
                  <Button size="sm" variant="secondary" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
                    {showAll ? t("common.hide") : t("product.showMore", { n: fmtNumber(topNew.length - TOP_STEP) })}
                  </Button>
                </div>
              )}
          </div>
        </Card>
        </TabsContent>
      </Tabs>
      <Footnote />
    </div>
  );
}
