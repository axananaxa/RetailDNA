import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Ban, PlusCircle, ShieldCheck, Store, Users, Wallet, ArrowRight } from "lucide-react";
import { useSupervisor } from "@/hooks/queries";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/DataTable";
import { ErrorState } from "@/components/States";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { KindBadge } from "@/components/KindBadge";
import { Footnote } from "@/components/Footnote";
import { EChart } from "@/components/charts/EChart";
import { hBarOption } from "@/components/charts/builders";
import { chartColors } from "@/components/charts/theme";
import { RecommendationList } from "@/features/recommendations/RecommendationList";
import { PlanTable } from "@/features/recommendations/PlanTable";
import { RiskSplit } from "@/features/RiskSplit";
import { fmtMoneyCompact, fmtNumber, fmtUnits } from "@/utils/format";
import { arr } from "@/utils/data";
import type { PlanRow, Recommendation, RepRow } from "@/types/api";

const STEP = 10;

/** "Показано N из M · Показать ещё" footer for long lists (all data stays reachable). */
function ShowMore({ shown, total, open, onToggle }: { shown: number; total: number; open: boolean; onToggle: () => void }) {
  const t = useT();
  if (total <= STEP) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-ink-muted sm:px-6">
      <span className="tabular-nums">{t("product.shownOf", { n: fmtNumber(shown), total: fmtNumber(total) })}</span>
      <Button size="sm" variant="secondary" onClick={onToggle} aria-expanded={open}>
        {open ? t("common.hide") : t("product.showMore", { n: fmtNumber(total - STEP) })}
      </Button>
    </div>
  );
}

export default function SupervisorDetailPage() {
  const { id = "" } = useParams();
  const t = useT();
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useSupervisor(id);
  const reps = arr<RepRow>(data?.reps);
  const topNew = arr<Recommendation>(data?.top_new);
  const topRisks = arr<PlanRow>(data?.top_risks);
  const [allNew, setAllNew] = useState(false);
  const [allRisks, setAllRisks] = useState(false);

  const riskOpt = useMemo(() => {
    const rows = [...reps].sort((a, b) => (b.n_new ?? 0) - (a.n_new ?? 0));
    return hBarOption(
      rows.map((r) => r.rep_name || r.rep_id),
      [
        // Missing risk data stays null (no bar, "—" in the tooltip), never a fake 0.
        { name: t("risk.low"), data: rows.map((r) => r.risk?.low ?? null), color: chartColors.low, format: (v) => fmtNumber(v) },
        { name: t("risk.medium"), data: rows.map((r) => r.risk?.medium ?? null), color: chartColors.medium, format: (v) => fmtNumber(v) },
        { name: t("risk.high"), data: rows.map((r) => r.risk?.high ?? null), color: chartColors.high, format: (v) => fmtNumber(v) },
      ],
      { stack: true, legend: true, valueFormat: (v) => fmtNumber(v) },
    );
  }, [reps, t]);

  /**
   * If every placement of the team has the same risk level (from the API counts), a comparison chart
   * would show identical bars — a one-line summary is more informative.
   */
  const uniform = useMemo(() => {
    const withData = reps.filter((r) => r.risk && ["low", "medium", "high"].some((k) => typeof r.risk[k as keyof typeof r.risk] === "number"));
    if (!withData.length || withData.length !== reps.length) return null;
    const levels = (["low", "medium", "high"] as const).filter((k) => withData.some((r) => (r.risk[k] ?? 0) > 0));
    if (levels.length !== 1) return null;
    const level = levels[0];
    return { level, total: withData.reduce((a, r) => a + (r.risk[level] ?? 0), 0), reps: withData.length };
  }, [reps]);

  if (isLoading) return <PageSkeleton />;
  if (error || !data?.supervisor) {
    return (
      <>
        <PageHeader title={`${t("common.supervisor")} ${id}`} back={{ to: "/supervisors", label: t("nav.supervisors") }} />
        <Card>
          <ErrorState error={error ?? new Error(t("common.notFound"))} onRetry={() => refetch()} />
        </Card>
      </>
    );
  }
  const s = data.supervisor;

  const columns: Column<RepRow>[] = [
    {
      key: "name",
      header: t("common.rep"),
      cell: (r) => (
        <div>
          <div className="font-medium text-ink">{r.rep_name || r.rep_id}</div>
          <div className="text-[11.5px] text-ink-muted">{r.rep_id}</div>
        </div>
      ),
    },
    { key: "outlets", header: t("sup.nOutlets"), align: "right", cell: (r) => fmtNumber(r.n_outlets) },
    { key: "cur", header: t("sup.current"), align: "right", cell: (r) => fmtMoneyCompact(r.current_amount) },
    { key: "nnew", header: t("sup.nNew"), align: "right", cell: (r) => fmtNumber(r.n_new) },
    { key: "new", header: t("sup.newAmount"), align: "right", cell: (r) => <span className="font-semibold text-forecast-strong">{fmtMoneyCompact(r.new_amount)}</span> },
    { key: "dns", header: t("sup.nDns"), align: "right", hideBelow: "md", cell: (r) => <span className={r.n_dns ? "font-medium text-danger-strong" : "text-ink-faint"}>{fmtNumber(r.n_dns)}</span> },
    { key: "verify", header: t("recs.kpiVerify"), align: "right", hideBelow: "lg", cell: (r) => fmtNumber(r.n_verify) },
    { key: "risk", header: t("common.risk"), hideBelow: "lg", cell: (r) => <div className="w-32"><RiskSplit risk={r.risk} showLegend={false} /></div> },
    {
      key: "link",
      header: "",
      align: "right",
      cell: (r) => (
        <Link
          to={`/recommendations?rep_id=${encodeURIComponent(r.rep_id)}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-medium text-primary-strong hover:text-ink"
        >
          {t("sup.openRecs")} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader back={{ to: "/supervisors", label: t("nav.supervisors") }} title={`${t("common.supervisor")} ${s.supervisor_id}`} subtitle={t("sup.detailSubtitle")} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard icon={<Users className="h-4 w-4" />} label={t("sup.nReps")} value={s.n_reps} format={(n) => fmtNumber(n)} />
        <KpiCard icon={<Store className="h-4 w-4" />} label={t("sup.nOutlets")} value={s.n_outlets} format={(n) => fmtNumber(n)} />
        <KpiCard tone="primary" icon={<Wallet className="h-4 w-4" />} kind="historical" label={t("sup.current")} value={s.current_amount} format={fmtMoneyCompact} />
        <KpiCard
          tone="success"
          icon={<PlusCircle className="h-4 w-4" />}
          kind="forecast"
          label={t("sup.newAmount")}
          value={s.new_amount}
          format={fmtMoneyCompact}
          sub={`${fmtNumber(s.n_new)} · ${fmtUnits(s.new_units, true)}`}
        />
        <KpiCard className="col-span-2 lg:col-span-1" tone="danger" icon={<Ban className="h-4 w-4" />} label={t("sup.nDns")} value={s.n_dns} format={(n) => fmtNumber(n)} />
      </div>

      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[1.5fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader title={t("sup.repsTitle")} className="pb-4" />
          <DataTable
            columns={columns}
            rows={reps}
            rowKey={(r) => r.rep_id}
            rowLabel={(r) => `${t("sup.openRecs")}: ${r.rep_name || r.rep_id}`}
            onRowClick={(r) => navigate(`/recommendations?rep_id=${encodeURIComponent(r.rep_id)}`)}
          />
        </Card>
        <Card>
          <CardHeader title={t("sup.riskDist")} actions={<KindBadge kind="forecast" />} />
          <CardBody>
            <RiskSplit risk={s.risk} />
            {uniform ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-line bg-subtle px-3.5 py-3 text-[13px] leading-5 text-ink-soft">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                <span>
                  {t("sup.uniformRisk", {
                    n: fmtNumber(uniform.total),
                    level: t(`risk.${uniform.level}`).toLowerCase(),
                    reps: fmtNumber(uniform.reps),
                  })}
                </span>
              </div>
            ) : (
              <div className="mt-4">
                <EChart option={riskOpt} height={Math.max(200, reps.length * 30 + 40)} ariaLabel={t("sup.riskDist")} />
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title={t("sup.topPlacements")} actions={<KindBadge kind="forecast" />} />
        <div className="mt-4">
          <RecommendationList items={allNew ? topNew : topNew.slice(0, STEP)} showRep />
          <ShowMore shown={allNew ? topNew.length : Math.min(STEP, topNew.length)} total={topNew.length} open={allNew} onToggle={() => setAllNew((v) => !v)} />
        </div>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title={t("sup.topRisks")} actions={<KindBadge kind="historical" />} className="pb-4" />
        <PlanTable rows={allRisks ? topRisks : topRisks.slice(0, STEP)} showAction showRep />
        <ShowMore shown={allRisks ? topRisks.length : Math.min(STEP, topRisks.length)} total={topRisks.length} open={allRisks} onToggle={() => setAllRisks((v) => !v)} />
      </Card>
      <Footnote />
    </div>
  );
}
