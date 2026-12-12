import { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Ban, Sparkles, Store, Users, Wallet } from "lucide-react";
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

export default function SupervisorDetailPage() {
  const { id = "" } = useParams();
  const t = useT();
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useSupervisor(id);
  const reps = arr<RepRow>(data?.reps);
  const topNew = arr<Recommendation>(data?.top_new);
  const topRisks = arr<PlanRow>(data?.top_risks);

  const riskOpt = useMemo(() => {
    const rows = [...reps].sort((a, b) => (b.n_new ?? 0) - (a.n_new ?? 0));
    return hBarOption(
      rows.map((r) => r.rep_name || r.rep_id),
      [
        { name: t("risk.low"), data: rows.map((r) => r.risk?.low ?? 0), color: chartColors.low, format: (v) => fmtNumber(v) },
        { name: t("risk.medium"), data: rows.map((r) => r.risk?.medium ?? 0), color: chartColors.medium, format: (v) => fmtNumber(v) },
        { name: t("risk.high"), data: rows.map((r) => r.risk?.high ?? 0), color: chartColors.high, format: (v) => fmtNumber(v) },
      ],
      { stack: true, legend: true, valueFormat: (v) => fmtNumber(v) },
    );
  }, [reps, t]);

  if (isLoading) return <PageSkeleton />;
  if (error || !data?.supervisor) {
    return (
      <>
        <PageHeader title={`${t("common.supervisor")} ${id}`} />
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
    { key: "new", header: t("sup.newAmount"), align: "right", cell: (r) => <span className="font-medium text-primary-strong">{fmtMoneyCompact(r.new_amount)}</span> },
    { key: "dns", header: t("sup.nDns"), align: "right", hideBelow: "md", cell: (r) => <span className={r.n_dns ? "text-risk-high" : "text-ink-faint"}>{fmtNumber(r.n_dns)}</span> },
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
          className="text-[12.5px] font-medium text-primary hover:text-primary-strong"
        >
          {t("sup.openRecs")} →
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Link to="/supervisors" className="inline-flex items-center gap-1 text-[12.5px] text-ink-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("nav.supervisors")}
      </Link>
      <PageHeader title={`${t("common.supervisor")} ${s.supervisor_id}`} subtitle={t("sup.subtitle")} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard icon={<Users className="h-4 w-4" />} label={t("sup.nReps")} value={s.n_reps} format={(n) => fmtNumber(n)} />
        <KpiCard icon={<Store className="h-4 w-4" />} label={t("sup.nOutlets")} value={s.n_outlets} format={(n) => fmtNumber(n)} />
        <KpiCard icon={<Wallet className="h-4 w-4" />} kind="historical" label={t("sup.current")} value={s.current_amount} format={fmtMoneyCompact} />
        <KpiCard
          accent="forecast"
          icon={<Sparkles className="h-4 w-4" />}
          kind="forecast"
          label={t("sup.newAmount")}
          value={s.new_amount}
          format={fmtMoneyCompact}
          sub={`${fmtNumber(s.n_new)} · ${fmtUnits(s.new_units, true)}`}
        />
        <KpiCard accent="risk" icon={<Ban className="h-4 w-4" />} label={t("sup.nDns")} value={s.n_dns} format={(n) => fmtNumber(n)} />
      </div>

      <div className="grid gap-4 2xl:grid-cols-[1.5fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader title={t("sup.repsTitle")} className="pb-3" />
          <DataTable columns={columns} rows={reps} rowKey={(r) => r.rep_id} onRowClick={(r) => navigate(`/recommendations?rep_id=${encodeURIComponent(r.rep_id)}`)} />
        </Card>
        <Card>
          <CardHeader title={t("sup.riskDist")} actions={<KindBadge kind="forecast" />} />
          <CardBody>
            <RiskSplit risk={s.risk} />
            <div className="mt-4">
              <EChart option={riskOpt} height={Math.max(200, reps.length * 30 + 40)} />
            </div>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("sup.topPlacements")} actions={<KindBadge kind="forecast" />} />
        <div className="mt-3">
          <RecommendationList items={topNew} showRep />
        </div>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title={t("sup.topRisks")} actions={<KindBadge kind="historical" />} className="pb-3" />
        <PlanTable rows={topRisks} showAction showRep />
      </Card>
      <Footnote />
    </div>
  );
}
