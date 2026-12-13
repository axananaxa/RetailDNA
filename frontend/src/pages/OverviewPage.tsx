import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Ban, Boxes, ChevronRight, ListChecks, MapPinned, PackageSearch, PlusCircle, ShieldAlert, TrendingUp, Wallet, BrainCircuit } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { useOverview } from "@/hooks/queries";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { MetricTrendCard } from "@/components/charts/MetricTrendCard";
import { Card, CardBody, CardFooter, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { KindBadge } from "@/components/KindBadge";
import { RiskBadge } from "@/components/RiskBadge";
import { Footnote } from "@/components/Footnote";
import { BarList } from "@/components/BarList";
import { GroupIcon } from "@/components/GroupIcon";
import { EmptyState, ErrorState } from "@/components/States";
import { groupColor, chartColors } from "@/components/charts/theme";
import { fmtCompact, fmtKg, fmtMoney, fmtMoneyCompact, fmtNumber, fmtPct, fmtQty, fmtRatio, fmtUnits, isNum, units } from "@/utils/format";
import { arr, sum } from "@/utils/data";
import { cn } from "@/utils/cn";
import type { GroupStat, ModelSummary, MonthlyPoint, OutletTypeStat, OverviewKpis, Recommendation, RiskStat } from "@/types/api";
import { dlGroup, dlType } from "@/i18n/data";
import { HelpTip } from "@/components/HelpTip";
import { usePeriods } from "@/hooks/usePeriods";

const RISK_BG = { low: "bg-success", medium: "bg-warning", high: "bg-danger" } as const;

/* ---------- Action plan: what reps should do next month (counts from /api/overview.kpis) ---------- */
function ActionTile({
  to,
  icon,
  tone,
  label,
  value,
  sub,
  kind,
}: {
  to: string;
  icon: React.ReactNode;
  tone: "success" | "forecast" | "danger" | "warning";
  label: string;
  value: string;
  sub?: string;
  kind?: "forecast" | "historical";
}) {
  const iconTone = {
    success: "bg-success-soft text-success-strong",
    forecast: "bg-forecast-soft text-forecast-strong",
    danger: "bg-danger-soft text-danger",
    warning: "bg-warning-soft text-warning-strong",
  }[tone];
  return (
    <Link
      to={to}
      className="card-interactive group flex min-w-0 flex-col rounded-lg border border-line bg-surface p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-hover sm:px-4 sm:py-3"
    >
      <span className="flex items-center justify-between gap-2">
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg", iconTone)} aria-hidden>
          {icon}
        </span>
        {kind ? <KindBadge kind={kind} withHint={false} /> : <ChevronRight className="h-4 w-4 text-ink-muted transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />}
      </span>
      <span className="mt-2 break-words text-[12.5px] font-medium leading-[17px] text-ink-muted [hyphens:auto] sm:text-[13px] sm:leading-[18px]">{label}</span>
      <span className="mt-0.5 text-[20px] font-bold leading-[26px] tracking-[-0.02em] tabular-nums text-ink sm:text-[24px] sm:leading-[30px]">{value}</span>
      {sub && <span className="mt-0.5 break-words text-[12px] leading-[17px] text-ink-muted [hyphens:auto] sm:text-[12.5px] sm:leading-[18px]">{sub}</span>}
    </Link>
  );
}

function ActionPlan({ k, loading, month, forecast }: { k: OverviewKpis | undefined; loading: boolean; month?: string; forecast?: string }) {
  const t = useT();
  return (
    <Card>
      <CardHeader
        title={month ? t("overview.planTitleMonth", { month }) : t("overview.planTitle")}
        subtitle={t("overview.planSubtitle")}
        icon={<ListChecks className="h-4 w-4" />}
        actions={
          <Link to="/recommendations" className={buttonClass("primary")}>
            {t("overview.goRecs")} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        }
      />
      <CardBody>
        {loading ? (
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[112px] rounded-lg" />
            ))}
          </div>
        ) : !k ? (
          <EmptyState compact />
        ) : (
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <ActionTile
              to="/recommendations"
              tone="success"
              icon={<PlusCircle className="h-4 w-4" />}
              label={t("overview.kpiNew")}
              value={isNum(k.rec_new_count) ? fmtNumber(k.rec_new_count) : "—"}
              sub={t("overview.kpiNewSub", { reps: fmtNumber(k.reps) })}
            />
            <ActionTile
              to="/recommendations"
              tone="forecast"
              kind="forecast"
              icon={<TrendingUp className="h-4 w-4" />}
              label={t("overview.kpiNewValue")}
              value={fmtMoneyCompact(k.rec_new_amount_kzt)}
              sub={t("overview.kpiNewValueSub", { units: fmtUnits(k.rec_new_units, true), kg: fmtKg(k.rec_new_kg) })}
            />
            <ActionTile
              to="/risk"
              tone="danger"
              icon={<Ban className="h-4 w-4" />}
              label={t("overview.kpiDns")}
              value={isNum(k.dns_count) ? fmtNumber(k.dns_count) : "—"}
              sub={t("overview.dnsText")}
            />
            <ActionTile
              to="/risk?kind=verify"
              tone="warning"
              icon={<PackageSearch className="h-4 w-4" />}
              label={t("overview.verifyTitle")}
              value={isNum(k.verify_count) ? fmtNumber(k.verify_count) : "—"}
              sub={t("overview.verifyText")}
            />
          </div>
        )}
        <div className="mt-3 flex items-start gap-1 text-[12.5px] leading-[18px] text-ink-muted">
          <p>
            {month && forecast && <span className="text-ink-soft">{t("overview.planPeriods", { placement: month, forecast })} </span>}
            {t("overview.planNote")}
          </p>
          <HelpTip term="factForecast" />
        </div>
      </CardBody>
    </Card>
  );
}

/* ---------- Forecast reliability (model vs baseline, from /api/overview.model) ---------- */
function Reliability({ model, loading }: { model: ModelSummary | undefined; loading: boolean }) {
  const t = useT();
  const ok = model && isNum(model.logmae) && isNum(model.baseline_logmae);
  const reduction = ok && model.baseline_logmae > 0 ? 1 - model.logmae / model.baseline_logmae : null;
  return (
    <Card className="flex flex-col">
      <CardHeader title={t("overview.reliabilityTitle")} subtitle={t("overview.reliabilitySubtitle")} icon={<BrainCircuit className="h-4 w-4" />} />
      <CardBody className="flex-1">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : !ok ? (
          <EmptyState compact />
        ) : (
          <>
            {reduction !== null && reduction > 0 && (
              <div className="text-[24px] font-bold leading-8 tracking-[-0.01em] text-ink">{t("overview.errorLower", { pct: fmtPct(reduction, 0) })}</div>
            )}
            <p className="mt-1 flex items-center gap-1 text-[12.5px] text-ink-muted">{t("overview.lowerBetter")} <HelpTip term="logmae" /></p>
            <div className="mt-5">
              <BarList
                items={[
                  { key: "base", label: <span className="inline-flex items-center gap-1">{t("overview.baselineLabel")} <HelpTip term="baseline" /></span>, value: model.baseline_logmae, display: fmtRatio(model.baseline_logmae), color: chartColors.baseline },
                  { key: "model", label: t("overview.modelLabel"), value: model.logmae, display: fmtRatio(model.logmae), color: chartColors.forecast },
                ]}
              />
            </div>
            <ul className="mt-5 space-y-2 border-t border-line pt-4 text-[13px] text-ink-soft">
              {isNum(model.ratio_x) && (
                <li className="flex gap-2">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-forecast" aria-hidden />
                  {t("overview.ratioText", { x: fmtRatio(model.ratio_x) })}
                </li>
              )}
              {isNum(model.within30) && (
                <li className="flex gap-2">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-forecast" aria-hidden />
                  {t("overview.within30Text", { pct: fmtPct(model.within30, 0) })}
                </li>
              )}
            </ul>
          </>
        )}
      </CardBody>
      <CardFooter>
        <Link to="/model" className="inline-flex items-center gap-1 font-medium text-primary-strong hover:text-ink">
          {t("overview.openModel")} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </CardFooter>
    </Card>
  );
}

/* ---------- Top opportunities: compact, action-oriented ---------- */
function Opportunities({ items, loading }: { items: Recommendation[]; loading: boolean }) {
  const t = useT();
  return (
    <Card className="flex flex-col">
      <CardHeader
        title={t("overview.oppTitle")}
        subtitle={t("overview.oppSubtitle")}
        icon={<PlusCircle className="h-4 w-4" />}
        actions={<KindBadge kind="forecast" />}
      />
      <div className="mt-4 flex-1">
        {loading ? (
          <div className="space-y-2 px-6 pb-6">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : !items.length ? (
          <EmptyState compact />
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {items.slice(0, 6).map((r, i) => (
              <li key={`${r.outlet_id}-${r.sku_id}`}>
                <Link
                  to={`/forecast?outlet_id=${encodeURIComponent(r.outlet_id)}&sku_id=${encodeURIComponent(r.sku_id)}`}
                  className="group grid grid-cols-[20px_32px_minmax(0,1fr)_auto] items-center gap-3 px-5 py-2.5 transition-colors hover:bg-subtle sm:px-6 md:grid-cols-[20px_32px_minmax(0,1fr)_64px_88px_100px_16px]"
                >
                  <span className="text-[12px] font-medium tabular-nums text-ink-muted">{i + 1}</span>
                  <GroupIcon group={r.group} />
                  <span className="min-w-0">
                    <span className="line-clamp-2 block text-[14px] font-medium leading-[19px] text-ink">{r.sku_name}</span>
                    <span className="block truncate text-[12.5px] text-ink-muted">
                      {r.outlet_id} · {dlType(r.outlet_type)}
                      {r.rep_name ? ` · ${t("common.rep")} ${r.rep_name}` : ""}
                    </span>
                  </span>
                  <span className="hidden text-right md:block">
                    <span className="block text-[14px] font-semibold tabular-nums text-forecast-strong">{fmtQty(r.units)}</span>
                    <span className="block text-[11.5px] text-ink-muted">{t("common.unitsShort")}{t("common.perMonthShort")}</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-[14px] font-semibold tabular-nums text-ink">{fmtMoneyCompact(r.amount_kzt)}</span>
                    <span className="block text-[11.5px] text-ink-muted">{t("common.perMonthLong")}</span>
                  </span>
                  <span className="hidden justify-self-end md:block">
                    <RiskBadge risk={r.risk} />
                  </span>
                  <ChevronRight className="hidden h-4 w-4 text-ink-faint transition-transform group-hover:translate-x-0.5 md:block" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <CardFooter>
        <span className="text-[12.5px] text-ink-muted">{t("forecast.expectedValueHint")}</span>
        <Link to="/recommendations" className="inline-flex items-center gap-1 font-medium text-primary-strong hover:text-ink">
          {t("overview.oppAll")} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </CardFooter>
    </Card>
  );
}

/* ---------- Risks: candidate distribution + action counts ---------- */
function Risks({ risk, loading }: { risk: RiskStat[]; loading: boolean }) {
  const t = useT();
  const order = ["low", "medium", "high"] as const;
  const byRisk = order.map((r) => risk.find((x) => x.risk === r) ?? null);
  const total = sum(byRisk.map((r) => r?.count ?? 0));
  return (
    <Card className="flex flex-col">
      <CardHeader title={t("overview.riskTitle")} subtitle={t("overview.riskCandidates")} icon={<ShieldAlert className="h-4 w-4" />} actions={<KindBadge kind="forecast" />} />
      <CardBody className="flex-1">
        {loading ? (
          <Skeleton className="h-40 w-full" />
        ) : !total ? (
          <EmptyState compact />
        ) : (
          <>
            <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden>
              {byRisk.map((r, i) =>
                r && r.count > 0 ? <div key={order[i]} className={cn("h-full first:rounded-l-full last:rounded-r-full", RISK_BG[order[i]])} style={{ width: `${(r.count / total) * 100}%` }} /> : null,
              )}
            </div>
            <ul className="mt-4 space-y-2.5">
              {byRisk.map((r, i) => (
                <li key={order[i]} className="flex items-center justify-between gap-3 text-[13px]">
                  <RiskBadge risk={order[i]} />
                  <span className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-semibold text-ink">{r ? fmtNumber(r.count) : "—"}</span>
                    <span className="w-10 text-right text-ink-muted">{r ? fmtPct(r.count / total, 0) : ""}</span>
                    <span className="hidden w-[72px] text-right text-ink-muted sm:inline">{r ? fmtMoneyCompact(r.amount_kzt) : ""}</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardBody>
      <CardFooter>
        <Link to="/risk" className="ml-auto inline-flex items-center gap-1 font-medium text-primary-strong hover:text-ink">
          {t("nav.risk")} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </CardFooter>
    </Card>
  );
}

export default function OverviewPage() {
  const t = useT();
  const { data, isLoading, error, refetch } = useOverview();
  const k = data?.kpis;
  const monthly = arr<MonthlyPoint>(data?.monthly);
  const groups = useMemo(() => [...arr<GroupStat>(data?.groups)].sort((a, b) => b.amount_kzt - a.amount_kzt), [data?.groups]);
  const types = useMemo(() => [...arr<OutletTypeStat>(data?.outlet_types)].sort((a, b) => b.amount_kzt - a.amount_kzt), [data?.outlet_types]);
  const risk = arr<RiskStat>(data?.risk);
  const top = arr<Recommendation>(data?.top_opportunities);

  const trendMetrics = useMemo(
    () => [
      { key: "amount", label: t("overview.metricAmount"), values: monthly.map((m) => m.amount_kzt), format: fmtMoney, axisFormat: (v: number) => fmtCompact(v), unit: "₸" },
      { key: "units", label: t("overview.metricUnits"), values: monthly.map((m) => m.units), format: (v: number) => fmtUnits(v), axisFormat: (v: number) => fmtCompact(v), unit: t("common.unitsShort") },
      { key: "kg", label: t("overview.metricKg"), values: monthly.map((m) => m.kg), format: fmtKg, axisFormat: (v: number) => fmtCompact(v), unit: units().kg },
      { key: "outlets", label: t("overview.metricOutlets"), values: monthly.map((m) => m.active_outlets), format: (v: number) => fmtNumber(v), unit: t("overview.nOutlets").toLowerCase() },
    ],
    [monthly, t],
  );

  // All hooks run before any early return (rules of hooks).
  const periods = usePeriods();
  const period = periods.ready ? periods.forecast : "";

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
    <div className="space-y-4 sm:space-y-5">
      <PageHeader title={t("overview.title")} subtitle={t("overview.subtitle")} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 [&>*:nth-child(2)]:[animation-delay:40ms] [&>*:nth-child(3)]:[animation-delay:80ms] [&>*]:animate-fade-in">
        <KpiCard
          className="col-span-2 sm:col-span-1"
          loading={isLoading}
          tone="primary"
          icon={<Wallet className="h-4 w-4" />}
          label={t("overview.kpiHist12")}
          kind="historical"
          value={k?.hist_amount_kzt}
          format={fmtMoneyCompact}
          sub={k ? t("overview.kpiHist12Sub", { n: fmtMoneyCompact(k.monthly_avg_amount_kzt), units: fmtUnits(k.hist_units, true) }) : undefined}
          help={<HelpTip term="factForecast" />}
        />
        <KpiCard
          loading={isLoading}
          icon={<MapPinned className="h-4 w-4" />}
          label={t("overview.kpiActive")}
          value={k?.active_outlets}
          format={(n) => fmtNumber(n)}
          sub={k ? t("overview.kpiActiveSub", { n: fmtNumber(k.outlets) }) : undefined}
          to="/outlets"
          linkLabel={t("overview.openOutlets")}
        />
        <KpiCard
          loading={isLoading}
          icon={<Boxes className="h-4 w-4" />}
          label={t("overview.kpiAssortment")}
          value={k?.current_pairs}
          format={(n) => fmtNumber(n)}
          sub={k ? t("overview.kpiAssortmentSub", { skus: fmtNumber(k.skus), reps: fmtNumber(k.reps) }) : undefined}
          to="/products"
          linkLabel={t("overview.openProducts")}
        />
      </div>

      <ActionPlan k={k} loading={isLoading} month={periods.placement || undefined} forecast={periods.forecast || undefined} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <MetricTrendCard
          className="xl:col-span-2"
          title={t("overview.trendTitle")}
          subtitle={t("overview.trendSub")}
          months={monthly.map((m) => m.month)}
          metrics={trendMetrics}
          loading={isLoading}
          height={260}
          footer={
            <div className="space-y-2 border-t border-line pt-3">
              {period && (
                <Link to="/forecast" className="flex items-start gap-2 text-[12.5px] font-medium leading-[18px] text-forecast-strong hover:text-ink">
                  <span className="mt-[9px] h-0 w-4 shrink-0 border-t-2 border-dashed border-forecast" aria-hidden />
                  <span>{t("overview.trendNote", { period })}</span>
                </Link>
              )}
              <Footnote />
            </div>
          }
        />
        <Reliability model={data?.model} loading={isLoading} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Opportunities items={top} loading={isLoading} />
        </div>
        <Risks risk={risk} loading={isLoading} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("overview.groupsTitle")} subtitle={t("overview.groupsSub")} actions={<KindBadge kind="historical" />} />
          <CardBody>
            {isLoading ? (
              <Skeleton className="h-56 w-full" />
            ) : groups.length ? (
              <BarList
                dense
                max={Math.max(...groups.map((g) => g.share))}
                items={groups.map((g, i) => ({
                  key: g.group,
                  label: dlGroup(g.group),
                  icon: <GroupIcon group={g.group} />,
                  value: g.share,
                  color: groupColor(g.group, i),
                  display: fmtPct(g.share, 1),
                  sub: `${fmtMoneyCompact(g.amount_kzt)} · ${t("overview.coverageShort", { pct: fmtPct(g.coverage, 0) })} · ${fmtNumber(g.n_skus)} SKU`,
                }))}
              />
            ) : (
              <EmptyState compact />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("overview.typesTitle")} subtitle={t("overview.typesSub")} actions={<KindBadge kind="historical" />} />
          <CardBody>
            {isLoading ? (
              <Skeleton className="h-56 w-full" />
            ) : types.length ? (
              <BarList
                dense
                items={types.map((x) => ({
                  key: x.type,
                  label: dlType(x.type),
                  value: x.amount_kzt,
                  display: fmtMoneyCompact(x.amount_kzt),
                  sub: `${t("overview.nOutletsShort", { n: fmtNumber(x.n_outlets) })} · ${fmtPct(x.share, 1)}`,
                }))}
              />
            ) : (
              <EmptyState compact />
            )}
          </CardBody>
        </Card>
      </div>

      {k && (
        <Footnote>
          {t("common.shipmentsFootnote")} · {t("overview.kpiHist12")}: {fmtMoney(k.hist_amount_kzt)}, {fmtUnits(k.hist_units, true)}, {fmtKg(k.hist_kg)}
        </Footnote>
      )}
    </div>
  );
}
