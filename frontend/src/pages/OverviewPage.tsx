import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Store, Package, Users, Wallet, Sparkles, TrendingUp, ArrowRight } from "lucide-react";
import { useOverview } from "@/hooks/queries";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { ChartCard } from "@/components/charts/ChartCard";
import { EChart } from "@/components/charts/EChart";
import { donutOption, hBarOption, monthlyAmountUnitsOption } from "@/components/charts/builders";
import { chartColors, groupColor } from "@/components/charts/theme";
import { Card, CardHeader } from "@/components/ui/card";
import { KindBadge } from "@/components/KindBadge";
import { RiskBadge } from "@/components/RiskBadge";
import { Footnote } from "@/components/Footnote";
import { ErrorState, TableSkeleton } from "@/components/States";
import { Skeleton } from "@/components/ui/skeleton";
import { RecommendationList } from "@/features/recommendations/RecommendationList";
import { ModelQualityChip } from "@/features/model/ModelQualityChip";
import { fmtCompact, fmtKg, fmtMoney, fmtMoneyCompact, fmtNumber, fmtPct, fmtUnits } from "@/utils/format";
import { arr, sum } from "@/utils/data";
import type { GroupStat, MonthlyPoint, OutletTypeStat, Recommendation, RiskStat } from "@/types/api";

const RISK_COLOR = { low: chartColors.low, medium: chartColors.medium, high: chartColors.high } as const;

function RiskOverview({ risk }: { risk: RiskStat[] }) {
  const order = ["low", "medium", "high"] as const;
  const byRisk = order.map((r) => risk.find((x) => x.risk === r) ?? { risk: r, count: 0, amount_kzt: 0 });
  const total = sum(byRisk.map((r) => r.count)) || 1;
  return (
    <div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-ink/[0.06]">
        {byRisk.map((r) => (
          <div key={r.risk} style={{ width: `${(r.count / total) * 100}%`, background: RISK_COLOR[r.risk] }} className="h-full transition-all duration-700" />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {byRisk.map((r) => (
          <div key={r.risk} className="rounded-lg border border-line p-3">
            <RiskBadge risk={r.risk} />
            <div className="mt-2 text-[20px] font-semibold tabular-nums leading-6 text-ink">{fmtNumber(r.count)}</div>
            <div className="text-[12px] text-ink-muted">{fmtPct(r.count / total, 0)} · {fmtMoneyCompact(r.amount_kzt)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function OverviewPage() {
  const t = useT();
  const { data, isLoading, error, refetch } = useOverview();
  const k = data?.kpis;
  const monthly = arr<MonthlyPoint>(data?.monthly);
  const groups = arr<GroupStat>(data?.groups);
  const types = arr<OutletTypeStat>(data?.outlet_types);
  const risk = arr<RiskStat>(data?.risk);
  const top = arr<Recommendation>(data?.top_opportunities);

  const trendOpt = useMemo(
    () =>
      monthlyAmountUnitsOption(
        monthly.map((m) => m.month),
        monthly.map((m) => m.amount_kzt),
        monthly.map((m) => m.units),
        { amountLabel: t("common.amount"), unitsLabel: t("common.units") },
      ),
    [monthly, t],
  );
  const groupOpt = useMemo(
    () => donutOption(groups.map((g, i) => ({ name: g.group, value: g.amount_kzt, color: groupColor(g.group, i) }))),
    [groups],
  );
  const typesOpt = useMemo(() => {
    const sorted = [...types].sort((a, b) => b.amount_kzt - a.amount_kzt);
    return hBarOption(
      sorted.map((x) => x.type),
      [{ name: t("common.amount"), data: sorted.map((x) => x.amount_kzt), color: chartColors.historical, format: fmtMoney }],
    );
  }, [types, t]);

  if (error && !data) {
    return (
      <>
        <PageHeader title={t("overview.title")} subtitle={t("overview.subtitle")} />
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      </>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t("overview.title")} subtitle={t("overview.subtitle")} actions={<ModelQualityChip model={data?.model} />} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          loading={isLoading}
          icon={<Store className="h-4 w-4" />}
          label={t("overview.kpiOutlets")}
          value={k?.outlets}
          format={(n) => fmtNumber(n)}
          sub={k ? t("overview.kpiOutletsSub", { n: fmtNumber(k.active_outlets) }) : undefined}
        />
        <KpiCard
          loading={isLoading}
          icon={<Package className="h-4 w-4" />}
          label={t("overview.kpiSkus")}
          value={k?.skus}
          format={(n) => fmtNumber(n)}
          sub={t("overview.kpiSkusSub")}
        />
        <KpiCard
          loading={isLoading}
          icon={<Users className="h-4 w-4" />}
          label={t("overview.kpiReps")}
          value={k?.reps}
          format={(n) => fmtNumber(n)}
          sub={k ? t("overview.kpiRepsSub", { n: fmtNumber(k.current_pairs) }) : undefined}
        />
        <KpiCard
          loading={isLoading}
          icon={<Wallet className="h-4 w-4" />}
          label={t("overview.kpiHist")}
          kind="historical"
          value={k?.hist_amount_kzt}
          format={fmtMoneyCompact}
          sub={k ? t("overview.kpiHistSub", { n: fmtMoneyCompact(k.monthly_avg_amount_kzt) }) : undefined}
        />
        <KpiCard
          loading={isLoading}
          accent="forecast"
          icon={<Sparkles className="h-4 w-4" />}
          label={t("overview.kpiRecCount")}
          kind="forecast"
          value={k?.rec_new_count}
          format={(n) => fmtNumber(n)}
          sub={k ? t("overview.kpiRecCountSub", { dns: fmtNumber(k.dns_count), verify: fmtNumber(k.verify_count) }) : undefined}
        />
        <KpiCard
          loading={isLoading}
          accent="forecast"
          icon={<TrendingUp className="h-4 w-4" />}
          label={t("overview.kpiRecValue")}
          kind="forecast"
          value={k?.rec_new_amount_kzt}
          format={fmtMoneyCompact}
          sub={k ? t("overview.kpiRecValueSub", { units: fmtUnits(k.rec_new_units, true), kg: fmtKg(k.rec_new_kg) }) : undefined}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title={t("overview.trendTitle")}
          subtitle={t("overview.trendSubtitle")}
          actions={<KindBadge kind="historical" />}
          loading={isLoading}
          isEmpty={!monthly.length}
          height={280}
          footer={<Footnote />}
        >
          <EChart option={trendOpt} height={280} ariaLabel={t("overview.trendTitle")} />
        </ChartCard>
        <ChartCard
          title={t("overview.groupsTitle")}
          subtitle={t("overview.groupsSubtitle")}
          actions={<KindBadge kind="historical" />}
          loading={isLoading}
          isEmpty={!groups.length}
          height={280}
        >
          <div className="grid grid-cols-[150px_1fr] items-center gap-2 sm:grid-cols-[170px_1fr] xl:grid-cols-1 2xl:grid-cols-[170px_1fr]">
            <EChart option={groupOpt} height={170} ariaLabel={t("overview.groupsTitle")} />
            <ul className="space-y-1.5">
              {groups.map((g, i) => (
                <li key={g.group} className="flex items-center gap-2 text-[12.5px]">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: groupColor(g.group, i) }} />
                  <span className="min-w-0 flex-1 truncate text-ink">{g.group}</span>
                  <span className="tabular-nums text-ink-muted">{fmtPct(g.share, 1)}</span>
                  <span className="w-[72px] text-right tabular-nums text-ink-soft">{fmtMoneyCompact(g.amount_kzt)}</span>
                </li>
              ))}
              <li className="!mt-2.5 border-t border-line pt-2 text-[11.5px] text-ink-muted">
                {t("overview.coverage")}:{" "}
                {groups.map((g) => `${g.group.split(" ")[0]} ${fmtPct(g.coverage, 0)}`).join(" · ")}
              </li>
            </ul>
          </div>
        </ChartCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title={t("overview.typesTitle")}
          subtitle={t("overview.typesSubtitle")}
          actions={<KindBadge kind="historical" />}
          loading={isLoading}
          isEmpty={!types.length}
          height={240}
        >
          <EChart option={typesOpt} height={Math.max(200, types.length * 30)} ariaLabel={t("overview.typesTitle")} />
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted">
            {[...types]
              .sort((a, b) => b.n_outlets - a.n_outlets)
              .map((x) => (
                <span key={x.type}>
                  {x.type}: <span className="tabular-nums text-ink-soft">{fmtNumber(x.n_outlets)}</span>
                </span>
              ))}
          </div>
        </ChartCard>
        <Card>
          <CardHeader title={t("overview.riskTitle")} subtitle={t("overview.riskSubtitle")} actions={<KindBadge kind="forecast" />} />
          <div className="px-5 pb-5 pt-4">
            {isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : risk.length ? (
              <RiskOverview risk={risk} />
            ) : (
              <div className="py-8 text-center text-[13px] text-ink-muted">{t("common.empty")}</div>
            )}
            <Link to="/risk" className="mt-4 inline-flex items-center gap-1 text-[12.5px] font-medium text-primary hover:text-primary-strong">
              {t("nav.risk")} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title={t("overview.topTitle")}
          subtitle={t("overview.topSubtitle")}
          actions={
            <>
              <KindBadge kind="forecast" />
              <Link to="/recommendations" className="text-[12.5px] font-medium text-primary hover:text-primary-strong">
                {t("nav.recommendations")} →
              </Link>
            </>
          }
        />
        <div className="mt-3">{isLoading ? <TableSkeleton rows={6} cols={6} /> : <RecommendationList items={top} showRep />}</div>
      </Card>
      {k && (
        <Footnote>
          {t("common.shipmentsFootnote")} · {t("overview.kpiHist")}: {fmtMoney(k.hist_amount_kzt)}, {fmtCompact(k.hist_units)} шт, {fmtKg(k.hist_kg)}
        </Footnote>
      )}
    </div>
  );
}
