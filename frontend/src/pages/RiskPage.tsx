import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { EChartsOption } from "echarts";
import { Ban, PackageSearch, PackageX, TrendingDown, Snowflake, Info } from "lucide-react";
import { useRisk } from "@/hooks/queries";
import { useUrlParams } from "@/hooks/useUrlParams";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/States";
import { KindBadge } from "@/components/KindBadge";
import { Footnote } from "@/components/Footnote";
import { EChart } from "@/components/charts/EChart";
import { axisCommon, baseTooltip, chartColors, groupColor } from "@/components/charts/theme";
import { RecommendationList } from "@/features/recommendations/RecommendationList";
import { PlanTable } from "@/features/recommendations/PlanTable";
import { fmtMoneyCompact, fmtNumber, fmtPct, fmtRatio } from "@/utils/format";
import { arr, sortBy } from "@/utils/data";
import type { IrregularProduct, PlanRow, Recommendation, RiskKind } from "@/types/api";

const KINDS: RiskKind[] = ["do_not_sell", "verify", "pack_risk", "low_demand"];
const isRecommendation = (x: unknown): x is Recommendation =>
  !!x && typeof x === "object" && ("expected_value_kzt" in x || "drivers" in x || "packs_2m" in x);

export default function RiskPage() {
  const t = useT();
  const { get, set } = useUrlParams();
  const kind = (KINDS.includes(get("kind") as RiskKind) ? get("kind") : "do_not_sell") as RiskKind;
  const page = Math.max(1, Number(get("page", "1")) || 1);
  const pageSize = Math.min(200, Math.max(10, Number(get("page_size", "25")) || 25));
  const { data, isLoading, isFetching, error, refetch } = useRisk(kind, page, pageSize);

  const s = data?.summary;
  const items = arr<PlanRow | Recommendation>(data?.items?.items);
  const total = data?.items?.total ?? 0;
  const irregular = useMemo(() => sortBy(arr<IrregularProduct>(data?.irregular_products), (p) => p.stale_share), [data?.irregular_products]);
  const recMode = items.length > 0 && isRecommendation(items[0]);

  const scatterOpt = useMemo<EChartsOption>(
    () => ({
      grid: { left: 8, right: 16, top: 16, bottom: 28, containLabel: true },
      tooltip: {
        ...baseTooltip,
        trigger: "item",
        formatter: (p: unknown) => {
          const d = (p as { data: { name: string; group: string; value: number[] } }).data;
          return `<b>${d.name}</b><br/>${d.group}<br/>${t("riskPage.staleShare")}: <b>${fmtPct(d.value[0], 0)}</b><br/>${t("riskPage.cvInterval")}: <b>${fmtRatio(d.value[1])}</b><br/>${t("riskPage.nPairs")}: <b>${fmtNumber(d.value[2])}</b>`;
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
            itemStyle: { color: groupColor(p.group), opacity: 0.8 },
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
    <div className="space-y-4">
      <PageHeader title={t("riskPage.title")} subtitle={t("riskPage.subtitle")} />

      {error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {KINDS.map((k) => {
              const Icon = ICONS[k];
              return (
                <div
                  key={k}
                  role="button"
                  tabIndex={0}
                  aria-pressed={k === kind}
                  className="cursor-pointer rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  onClick={() => set({ kind: k === "do_not_sell" ? null : k }, { resetPage: true })}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && set({ kind: k === "do_not_sell" ? null : k }, { resetPage: true })}
                >
                  <KpiCard
                    loading={isLoading}
                    accent={k === kind ? "risk" : "default"}
                    className={k === kind ? "ring-1 ring-risk-high/30" : "hover:border-line-strong"}
                    icon={<Icon className="h-4 w-4" />}
                    label={t(`riskPage.${k}`)}
                    value={s?.[k]}
                    format={(n) => fmtNumber(n)}
                  />
                </div>
              );
            })}
            <KpiCard loading={isLoading} icon={<Snowflake className="h-4 w-4" />} label={t("riskPage.frozen")} value={s?.frozen_amount_kzt} format={fmtMoneyCompact} sub={t("riskPage.frozenHint")} />
          </div>

          <Tabs value={kind} onValueChange={(v) => set({ kind: v === "do_not_sell" ? null : v }, { resetPage: true })}>
            <TabsList>
              {KINDS.map((k) => (
                <TabsTrigger key={k} value={k}>
                  {t(`riskPage.${k}`)}
                  {s && <Badge tone={k === "do_not_sell" ? "high" : "medium"}>{fmtNumber(s[k])}</Badge>}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <Card className="overflow-hidden">
            <div className="flex items-start gap-2.5 border-b border-line bg-canvas/60 px-4 py-3">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" />
              <p className="flex-1 text-[13px] text-ink-soft">{t(`riskPage.desc_${kind}`)}</p>
              <KindBadge kind={kind === "do_not_sell" || kind === "verify" ? "historical" : "forecast"} />
            </div>
            {isLoading ? (
              <TableSkeleton rows={10} />
            ) : !items.length ? (
              <EmptyState />
            ) : (
              <div className={isFetching ? "opacity-60 transition-opacity" : "transition-opacity"}>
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

          <div className="grid gap-4 xl:grid-cols-[1fr_1.1fr]">
            <Card>
              <CardHeader title={t("riskPage.irregularTitle")} subtitle={t("riskPage.irregularSubtitle")} actions={<KindBadge kind="historical" />} />
              <CardBody>{irregular.length ? <EChart option={scatterOpt} height={300} /> : isLoading ? <TableSkeleton rows={6} /> : <EmptyState compact />}</CardBody>
            </Card>
            <Card className="overflow-hidden">
              <CardHeader title={t("riskPage.irregularTitle")} className="pb-3" />
              {irregular.length ? (
                <div className="max-h-[340px] overflow-y-auto">
                  <Table>
                    <THead className="sticky top-0">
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
                            <Link to={`/products/${encodeURIComponent(p.sku_id)}`} className="font-medium text-ink hover:text-primary">
                              {p.name}
                            </Link>
                            <div className="text-[11.5px] text-ink-muted">{p.group}</div>
                          </TD>
                          <TD className="text-right tabular-nums">
                            <span className={p.stale_share >= 0.3 ? "font-medium text-risk-high" : ""}>{fmtPct(p.stale_share, 0)}</span>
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
      <Footnote />
    </div>
  );
}
