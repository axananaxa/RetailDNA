import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ChevronRight, UserCog } from "lucide-react";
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
    <div className="space-y-4">
      <PageHeader title={t("sup.title")} subtitle={t("sup.subtitle")} />
      {error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={() => refetch()} />
        </Card>
      ) : isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[220px] rounded-xl" />
          ))}
        </div>
      ) : !rows.length ? (
        <Card>
          <EmptyState />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((s, i) => (
            <motion.div key={s.supervisor_id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <Link to={`/supervisors/${encodeURIComponent(s.supervisor_id)}`} className="group block">
                <Card className="p-5 transition-shadow group-hover:shadow-pop">
                  <div className="flex items-center gap-3">
                    <span className="rounded-lg bg-ink/[0.05] p-2 text-ink-soft">
                      <UserCog className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-semibold text-ink">
                        {t("common.supervisor")} {s.supervisor_id}
                      </div>
                      <div className="text-[12.5px] text-ink-muted">
                        {fmtNumber(s.n_reps)} {t("sup.nReps")} · {fmtNumber(s.n_outlets)} {t("sup.nOutlets").toLowerCase()}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-ink-faint transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11.5px] text-ink-muted">
                        {t("sup.current")} <KindBadge kind="historical" withHint={false} />
                      </div>
                      <div className="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">{fmtMoneyCompact(s.current_amount)}</div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-[11.5px] text-ink-muted">
                        {t("sup.newAmount")} <KindBadge kind="forecast" withHint={false} />
                      </div>
                      <div className="mt-0.5 text-[18px] font-semibold tabular-nums text-primary-strong">{fmtMoneyCompact(s.new_amount)}</div>
                      <div className="text-[11.5px] text-ink-muted">
                        {fmtNumber(s.n_new)} · {fmtUnits(s.new_units, true)}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex items-end gap-4">
                    <div className="flex-1">
                      <div className="mb-1 text-[11.5px] text-ink-muted">{t("sup.riskDist")}</div>
                      <RiskSplit risk={s.risk} />
                    </div>
                    <div className="text-right">
                      <div className="text-[11.5px] text-ink-muted">{t("sup.nDns")}</div>
                      <div className="text-[15px] font-semibold tabular-nums text-risk-high">{fmtNumber(s.n_dns)}</div>
                    </div>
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
