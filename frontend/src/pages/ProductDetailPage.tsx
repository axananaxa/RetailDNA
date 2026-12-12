import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Ban, Package, Store, Target, Wallet } from "lucide-react";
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
import { hBarOption, monthlyAmountUnitsOption } from "@/components/charts/builders";
import { chartColors, groupColor } from "@/components/charts/theme";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { RecommendationList } from "@/features/recommendations/RecommendationList";
import { QualityChip } from "@/features/products/ProductBits";
import { fmtKg, fmtMoney, fmtMoneyCompact, fmtNumber, fmtPct, fmtQty, fmtRatio } from "@/utils/format";
import { arr, sortBy } from "@/utils/data";
import type { ProductByType, ProductCategory, ProductMonthly, Recommendation, RelatedProduct } from "@/types/api";

function Metric({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="text-[11.5px] text-ink-muted">{label}</div>
      <div className="mt-1 text-[18px] font-semibold tabular-nums text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-[11.5px] text-ink-faint">{hint}</div>}
    </div>
  );
}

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

  const monthlyOpt = useMemo(
    () =>
      monthlyAmountUnitsOption(
        monthly.map((m) => m.month),
        monthly.map((m) => m.amount_kzt),
        monthly.map((m) => m.units),
        { amountLabel: t("common.amount"), unitsLabel: t("common.units") },
      ),
    [monthly, t],
  );
  const typeOpt = useMemo(() => {
    const rows = sortBy(byType, (r) => r.coverage);
    return hBarOption(
      rows.map((r) => r.type),
      [{ name: t("product.coverage"), data: rows.map((r) => r.coverage), color: chartColors.historical }],
      { valueFormat: (v) => fmtPct(v, 0) },
    );
  }, [byType, t]);

  if (isLoading) return <PageSkeleton />;
  if (error || !data?.product) {
    return (
      <>
        <PageHeader title={id} />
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
    <div className="space-y-4">
      <Link to="/products" className="inline-flex items-center gap-1 text-[12.5px] text-ink-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("nav.products")}
      </Link>
      <PageHeader
        title={p.name}
        subtitle={`${p.sku_id} · ${t("common.price")} ${fmtMoney(p.price_kzt)} · ${t("common.weight")} ${fmtKg(p.weight_kg)} · ${t("common.minPack")} ${fmtNumber(p.min_pack)} шт`}
        badges={
          <Badge tone="outline">
            <span className="h-2 w-2 rounded-sm" style={{ background: groupColor(p.group) }} />
            {p.group}
          </Badge>
        }
        actions={
          <Link
            to={`/forecast?sku_id=${encodeURIComponent(p.sku_id)}`}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3.5 text-sm font-medium text-ink hover:bg-canvas"
          >
            {t("nav.forecast")} →
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        <KpiCard icon={<Store className="h-4 w-4" />} kind="historical" label={t("products.nOutlets")} value={p.n_outlets} format={(n) => fmtNumber(n)} sub={`${t("product.coverage")}: ${fmtPct(p.coverage)}`} />
        <KpiCard icon={<Package className="h-4 w-4" />} kind="historical" label={t("products.colUnits")} value={p.units_month} format={(n) => `${fmtQty(n)} шт`} sub={`${t("products.avgPerOutlet")}: ${fmtQty(p.avg_units_per_outlet)}`} />
        <KpiCard icon={<Wallet className="h-4 w-4" />} kind="historical" label={t("outlets.colAmount")} value={p.amount_month} format={fmtMoneyCompact} />
        <KpiCard accent="forecast" icon={<Target className="h-4 w-4" />} kind="forecast" label={t("product.potentialOutlets")} value={p.potential_outlets} format={(n) => fmtNumber(n)} />
        <KpiCard accent="forecast" icon={<Wallet className="h-4 w-4" />} kind="forecast" label={t("product.potentialAmount")} value={p.potential_amount} format={fmtMoneyCompact} />
        <KpiCard accent="risk" icon={<Ban className="h-4 w-4" />} label={t("product.dns")} value={p.n_dns} format={(n) => fmtNumber(n)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title={t("product.monthlyTitle")} actions={<KindBadge kind="historical" />} isEmpty={!monthly.length} height={260} footer={<Footnote />}>
          <EChart option={monthlyOpt} height={260} />
        </ChartCard>
        <Card>
          <CardHeader title={t("product.qualityTitle")} actions={<QualityChip logmae={fq?.logmae} n={fq?.n} />} />
          <CardBody className="grid grid-cols-2 gap-2">
            <Metric label="logMAE" value={fmtRatio(fq?.logmae)} hint={`${t("product.baselineLogmae")}: ${fmtRatio(fq?.baseline_logmae)}`} />
            <Metric label="WAPE" value={fmtPct(fq?.wape, 0)} hint={`n = ${fmtNumber(fq?.n)}`} />
            <Metric label={t("product.bias")} value={fmtRatio(fq?.bias)} />
            <Metric label={t("product.ratio")} value={sb ? `×${fmtRatio(sb.ratio)}` : "—"} hint={t("product.biasTitle")} />
            <div className="col-span-2 rounded-lg bg-canvas p-3 text-[12px] text-ink-soft">
              <div className="mb-1 font-medium text-ink">{t("product.biasTitle")}</div>
              {t("product.biasText")}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                <span>
                  {t("product.stockedMedian")}: <b className="text-ink">{fmtQty(sb?.stocked_median)} шт</b>
                </span>
                <span>
                  {t("product.newMedian")}: <b className="text-primary-strong">{fmtQty(sb?.new_median_forecast)} шт</b>
                </span>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title={t("product.byTypeTitle")} subtitle={t("product.byTypeSubtitle")} isEmpty={!byType.length} height={220}>
          <EChart option={typeOpt} height={Math.max(180, byType.length * 30)} />
          <Table className="mt-2">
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
                  <TD>{r.type}</TD>
                  <TD className="text-right tabular-nums">{fmtNumber(r.n_outlets)}</TD>
                  <TD className="text-right tabular-nums">{fmtQty(r.median_units)}</TD>
                  <TD className="text-right tabular-nums text-primary-strong">{fmtQty(r.forecast_median_new)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </ChartCard>
        <Card>
          <CardHeader title={t("product.relatedTitle")} subtitle={t("product.relatedSubtitle")} />
          <CardBody>
            {related.length ? (
              <ul className="space-y-1">
                {related.map((r) => (
                  <li key={r.sku_id}>
                    <Link to={`/products/${encodeURIComponent(r.sku_id)}`} className="grid grid-cols-[1fr_120px_56px] items-center gap-3 rounded-md px-2 py-1.5 hover:bg-canvas">
                      <span className="min-w-0 truncate text-[13px] text-ink">
                        {r.name} <span className="text-ink-faint">· {r.sku_id}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/[0.07]">
                          <span className="block h-full rounded-full bg-secondary" style={{ width: `${((r.lift || 0) / maxLift) * 100}%` }} />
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

      <Card>
        <CardHeader title={t("product.categoriesTitle")} subtitle={t("product.categoriesSubtitle")} actions={<KindBadge kind="forecast" />} />
        <CardBody>
          {categories.length ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
              {categories.map((c) => (
                <div key={c.code} className="flex flex-col rounded-lg border border-line p-3">
                  <div className="flex items-center gap-2">
                    <Badge tone={c.code === "KA" ? "secondary" : c.code <= "B" ? "primary" : "neutral"} className="font-bold">
                      {c.code}
                    </Badge>
                    <span className="truncate text-[13px] font-medium text-ink">{c.label}</span>
                  </div>
                  <p className="mt-1.5 flex-1 text-[12px] leading-4 text-ink-muted">{c.description}</p>
                  <div className="mt-2 flex items-end justify-between text-[12px]">
                    <div>
                      <div className="text-ink-faint">{t("product.nOutlets")}</div>
                      <div className="font-semibold tabular-nums text-ink">{fmtNumber(c.n_outlets)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-ink-faint">{t("product.medianPotential")}</div>
                      <div className="font-semibold tabular-nums text-primary-strong">{fmtQty(c.median_potential)} шт</div>
                    </div>
                  </div>
                  {(c.p25 != null || c.share_stocked != null || c.top_type) && (
                    <div className="mt-2 space-y-0.5 border-t border-line pt-2 text-[11.5px] text-ink-muted">
                      {c.p25 != null && c.p75 != null && (
                        <div>
                          {t("product.interquartile")}: <span className="tabular-nums text-ink-soft">{fmtQty(c.p25)}–{fmtQty(c.p75)} шт</span>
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
                    <Link to={`/outlets/${encodeURIComponent(c.example_outlet)}`} className="mt-2 text-[12px] text-ink-muted hover:text-primary">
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

      <Card>
        <CardHeader title={t("product.topNewTitle")} actions={<KindBadge kind="forecast" />} />
        <div className="mt-3">
          <RecommendationList items={topNew} showProduct={false} showRep />
        </div>
      </Card>
      <Footnote />
    </div>
  );
}
