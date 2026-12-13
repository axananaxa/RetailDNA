import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Ban, UserCog } from "lucide-react";
import { useSupervisors } from "@/hooks/queries";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/States";
import { KindBadge } from "@/components/KindBadge";
import { Footnote } from "@/components/Footnote";
import { RiskSplit } from "@/features/RiskSplit";
import { fmtMoneyCompact, fmtNumber, fmtUnits } from "@/utils/format";
import { arr } from "@/utils/data";
import type { SupervisorRow } from "@/types/api";

export default function SupervisorsPage() {
  const t = useT();
  const { data, isLoading, error, refetch } = useSupervisors();
  const rows = [...arr<SupervisorRow>(data)].sort((a, b) => a.supervisor_id.localeCompare(b.supervisor_id, "ru", { numeric: true }));

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader title={t("sup.title")} subtitle={t("sup.subtitle")} />
      {error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[260px] rounded-xl" />
          ))}
        </div>
      ) : !rows.length ? (
        <Card>
          <EmptyState />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((s, i) => (
            <motion.div key={s.supervisor_id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03, duration: 0.2 }}>
              <Link
                to={`/supervisors/${encodeURIComponent(s.supervisor_id)}`}
                className="group block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-hover"
              >
                <Card className="flex h-full flex-col transition-colors duration-150 group-hover:border-line-strong">
                  <div className="flex items-center gap-3 px-5 pt-5 sm:px-6">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary-strong" aria-hidden>
                      <UserCog className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[16px] font-semibold text-ink">
                        {t("common.supervisor")} {s.supervisor_id}
                      </div>
                      <div className="text-[13px] text-ink-muted">
                        {fmtNumber(s.n_reps)} {t("sup.nReps")} · {fmtNumber(s.n_outlets)} {t("sup.nOutlets").toLowerCase()}
                      </div>
                    </div>
                  </div>
                  <dl className="mt-5 grid grid-cols-2 gap-4 px-5 sm:px-6">
                    <div>
                      <dt className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-ink-muted">
                        {t("sup.current")} <KindBadge kind="historical" withHint={false} />
                      </dt>
                      <dd className="mt-1 text-[22px] font-bold tabular-nums text-ink">{fmtMoneyCompact(s.current_amount)}</dd>
                    </div>
                    <div>
                      <dt className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-ink-muted">
                        {t("sup.newAmount")} <KindBadge kind="forecast" withHint={false} />
                      </dt>
                      <dd className="mt-1 text-[22px] font-bold tabular-nums text-forecast-strong">{fmtMoneyCompact(s.new_amount)}</dd>
                      <dd className="text-[12px] text-ink-muted">
                        {fmtNumber(s.n_new)} · {fmtUnits(s.new_units, true)}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-5 flex flex-1 items-end gap-4 px-5 pb-5 sm:px-6">
                    <div className="flex-1">
                      <div className="mb-1.5 text-[12px] text-ink-muted">{t("sup.riskDist")}</div>
                      <RiskSplit risk={s.risk} />
                    </div>
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1 text-[12px] text-ink-muted">
                        <Ban className="h-3.5 w-3.5 text-danger" aria-hidden /> {t("sup.nDns")}
                      </div>
                      <div className="text-[16px] font-bold tabular-nums text-ink">{fmtNumber(s.n_dns)}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[13px] font-medium text-primary-strong sm:px-6">
                    {t("sup.openTeam")}
                    <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
                  </div>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
      <Footnote />
    </div>
  );
}
