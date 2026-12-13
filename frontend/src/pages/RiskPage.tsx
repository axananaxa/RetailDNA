import { useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import type { EChartsOption } from "echarts";
import { Ban, PackageSearch, PackageX, TrendingDown, Snowflake, Activity } from "lucide-react";
import { useRisk } from "@/hooks/queries";
import { useUrlParams } from "@/hooks/useUrlParams";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/States";
import { KindBadge } from "@/components/KindBadge";
import { Footnote } from "@/components/Footnote";
import { Callout } from "@/components/Callout";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/utils/cn";
import { EChart } from "@/components/charts/EChart";
import { axisCommon, baseTooltip, chartColors, groupColor } from "@/components/charts/theme";
import { RecommendationList } from "@/features/recommendations/RecommendationList";
import { PlanTable } from "@/features/recommendations/PlanTable";
import { fmtMoneyCompact, fmtNumber, fmtPct, fmtRatio } from "@/utils/format";
import { arr, sortBy } from "@/utils/data";
import type { IrregularProduct, PlanRow, Recommendation, RiskKind } from "@/types/api";
import { dlGroup } from "@/i18n/data";
import { ChartExpand } from "@/components/charts/ChartExpand";
import { DnsQualityBlock, ReplayBlock } from "@/features/commercial/CommercialBlocks";

const KINDS: RiskKind[] = ["do_not_sell", "verify", "pack_risk", "low_demand"];
const KIND_STYLE: Record<RiskKind, { icon: string; tone: "danger" | "warning" }> = {
  do_not_sell: { icon: "bg-danger-soft text-danger", tone: "danger" },
  verify: { icon: "bg-warning-soft text-warning-strong", tone: "warning" },
  pack_risk: { icon: "bg-warning-soft text-warning-strong", tone: "warning" },
  low_demand: { icon: "bg-subtle text-ink-muted ring-1 ring-inset ring-line", tone: "warning" },
};

/** Categories whose rows are recommendation candidates (forecast-based); the others are plan rows. */
const REC_KINDS = new Set<RiskKind>(["pack_risk", "low_demand"]);

const isRecommendation = (x: unknown): x is Recommendation =>
  !!x && typeof x === "object" && ("expected_value_kzt" in x || "drivers" in x || "packs_2m" in x);

export default function RiskPage() {
  const t = useT();
  const { get, set } = useUrlParams();
  const kind = (KINDS.includes(get("kind") as RiskKind) ? get("kind") : "do_not_sell") as RiskKind;
  const page = Math.max(1, Number(get("page", "1")) || 1);
  const pageSize = Math.min(200, Math.max(10, Number(get("page_size", "25")) || 25));
  const { data, isLoading, isFetching, error, refetch } = useRisk(kind, page, pageSize);

  // Summary and irregular products do not depend on the category: keep the last ones while a new category loads.
  const lastSummary = useRef(data?.summary);
  const lastIrregular = useRef(data?.irregular_products);
  if (data?.summary) lastSummary.current = data.summary;
  if (data?.irregular_products) lastIrregular.current = data.irregular_products;
  const s = data?.summary ?? lastSummary.current;
  const summaryLoading = !s;
  const listLoading = isLoading || !data;
  const items = arr<PlanRow | Recommendation>(data?.items?.items);
  const total = data?.items?.total ?? 0; // pagination only; the visible count comes from the summary
  const irregularSrc = data?.irregular_products ?? lastIrregular.current;
  const irregular = useMemo(() => sortBy(arr<IrregularProduct>(irregularSrc), (p) => p.stale_share), [irregularSrc]);
  // Table structure follows the ACTIVE category; the row shape is only a safety net if the API ever differs.
  const expectRec = REC_KINDS.has(kind);
  const recMode = items.length > 0 && isRecommendation(items[0]) !== expectRec ? isRecommendation(items[0]) : expectRec;

  const scatterOpt = useMemo<EChartsOption>(
    () => ({
      grid: { left: 8, right: 16, top: 16, bottom: 28, containLabel: true },
      tooltip: {
        ...baseTooltip,
        trigger: "item",
        formatter: (p: unknown) => {
          const d = (p as { data: { name: string; group: string; value: number[] } }).data;
          return `<b>${d.name}</b><br/>${dlGroup(d.group)}<br/>${t("riskPage.staleShare")}: <b>${fmtPct(d.value[0], 0)}</b><br/>${t("riskPage.cvInterval")}: <b>${fmtRatio(d.value[1])}</b><br/>${t("riskPage.nPairs")}: <b>${fmtNumber(d.value[2])}</b>`;
        },
      },
      xAxis: {
        type: "value",
        name: t("riskPage.staleShare"),
        nameLocation: "middle",
        nameGap: 24,
        nameTextStyle: { color: chartColors.muted, fontSize: 11 },
        ...axisCommon,
        axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => fmtPct(v, 0) },
      },
      yAxis: {
        type: "value",
        name: t("riskPage.cvInterval"),
        nameTextStyle: { color: chartColors.muted, fontSize: 11 },
        ...axisCommon,
        axisLine: { show: false },
      },
      series: [
        {
          type: "scatter",
          data: irregular.map((p) => ({
            name: p.name,
            group: p.group,
            value: [p.stale_share, p.cv_interval, p.n_pairs],
            itemStyle: { color: groupColor(p.group), opacity: 0.85, borderColor: "#fff", borderWidth: 1 },
          })),
          symbolSize: (v: number[]) => {
            const max = Math.max(1, ...irregular.map((p) => p.n_pairs || 0));
            return 8 + 18 * Math.sqrt((v[2] || 0) / max);
          },
        },
      ],
    }),
    [irregular, t],
  );

  const ICONS = { do_not_sell: Ban, verify: PackageSearch, pack_risk: PackageX, low_demand: TrendingDown } as const;

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader title={t("riskPage.title")} subtitle={t("riskPage.subtitle")} />

      {error && !s ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : (
        <>
          <div role="group" aria-label={t("riskPage.categoryLabel")} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
            {KINDS.map((k) => {
              const Icon = ICONS[k];
              const on = k === kind;
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ kind: k === "do_not_sell" ? null : k }, { resetPage: true })}
                  className={cn(
                    "flex min-w-0 flex-col rounded-xl border bg-surface px-3.5 py-3 text-left shadow-card sm:px-5 sm:py-4 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-hover",
                    on ? "border-primary ring-1 ring-primary" : "border-line hover:border-line-strong hover:bg-subtle",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", KIND_STYLE[k].icon)} aria-hidden>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[13px] font-medium text-ink-muted">{t(`riskPage.${k}`)}</span>
                  </span>
                  {summaryLoading ? (
                    <Skeleton className="mt-4 h-8 w-24" />
                  ) : (
                    <span className="mt-2 text-[20px] font-bold leading-[26px] tracking-[-0.02em] tabular-nums text-ink sm:mt-3 sm:text-[28px] sm:leading-[34px]">{s ? fmtNumber(s[k]) : "—"}</span>
                  )}
                </button>
              );
            })}
            <KpiCard
              loading={summaryLoading}
              icon={<Snowflake className="h-4 w-4" />}
              label={t("riskPage.frozen")}
              value={s?.frozen_amount_kzt}
              format={fmtMoneyCompact}
              sub={t("riskPage.frozenHint")}
              className="col-span-2 lg:col-span-1"
            />
          </div>

          <Card className="overflow-hidden">
            <CardHeader
              title={t("riskPage.tableTitle")}
              subtitle={`${t(`riskPage.${kind}`)} · ${s ? fmtNumber(s[kind]) : "—"}`}
              actions={<KindBadge kind={kind === "do_not_sell" || kind === "verify" ? "historical" : "forecast"} />}
            />
            <div className="px-5 pb-4 pt-4 sm:px-6">
              <Callout tone={KIND_STYLE[kind].tone === "danger" ? "neutral" : "warning"} icon={(() => { const I = ICONS[kind]; return <I className="h-4 w-4" />; })()}>
                {t(`riskPage.desc_${kind}`)}
              </Callout>
            </div>
            {error && !data ? (
              <ErrorState error={error} onRetry={() => refetch()} />
            ) : listLoading ? (
              <TableSkeleton rows={10} />
            ) : !items.length ? (
              <EmptyState />
            ) : (
              <div className={cn("border-t border-line transition-opacity", isFetching && "opacity-60")}>
                {recMode ? (
                  <RecommendationList items={items as Recommendation[]} showRep startIndex={(page - 1) * pageSize} />
                ) : (
                  <PlanTable rows={items as PlanRow[]} showRep />
                )}
              </div>
            )}
            {total > 0 && (
              <Pagination page={page} pageSize={pageSize} total={total} onPage={(p) => set({ page: p })} onPageSize={(n) => set({ page_size: n }, { resetPage: true })} />
            )}
          </Card>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.1fr]">
            <Card>
              <CardHeader
                title={t("riskPage.irregularTitle")}
                subtitle={t("riskPage.irregularSubtitle")}
                icon={<Activity className="h-4 w-4" />}
                actions={
                  <>
                    <KindBadge kind="historical" />
                    {irregular.length > 0 && <ChartExpand title={t("riskPage.irregularTitle")} subtitle={t("riskPage.irregularSubtitle")} option={scatterOpt} toolbar={<KindBadge kind="historical" />} />}
                  </>
                }
              />
              <CardBody>{irregular.length ? <EChart option={scatterOpt} height={300} /> : !irregularSrc ? <TableSkeleton rows={6} /> : <EmptyState compact />}</CardBody>
            </Card>
            <Card className="overflow-hidden">
              <CardHeader title={t("riskPage.irregularTitle")} subtitle={`${t("riskPage.staleShare")} · ${t("riskPage.cvInterval")}`} className="pb-4" />
              {irregular.length ? (
                <div className="border-t border-line">
                  <Table maxHeight={360}>
                    <THead>
                      <tr>
                        <TH>{t("common.product")}</TH>
                        <TH className="text-right">{t("riskPage.staleShare")}</TH>
                        <TH className="text-right">{t("riskPage.cvInterval")}</TH>
                        <TH className="text-right">{t("riskPage.nPairs")}</TH>
                      </tr>
                    </THead>
                    <TBody>
                      {irregular.map((p) => (
                        <TR key={p.sku_id}>
                          <TD>
                            <Link to={`/products/${encodeURIComponent(p.sku_id)}`} className="font-medium text-ink hover:text-primary-strong">
                              {p.name}
                            </Link>
                            <div className="text-[11.5px] text-ink-muted">{dlGroup(p.group)}</div>
                          </TD>
                          <TD className="text-right tabular-nums">
                            <span className={p.stale_share >= 0.3 ? "font-semibold text-danger-strong" : ""}>{fmtPct(p.stale_share, 0)}</span>
                          </TD>
                          <TD className="text-right tabular-nums">{fmtRatio(p.cv_interval)}</TD>
                          <TD className="text-right tabular-nums">{fmtNumber(p.n_pairs)}</TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </div>
              ) : (
                <EmptyState compact />
              )}
            </Card>
          </div>
        </>
      )}
      {/* Commercial checks (API_COMMERCIAL.md): hidden when the backend module is absent or not ready */}
      <ReplayBlock />
      <DnsQualityBlock />
      <Footnote />
    </div>
  );
}
