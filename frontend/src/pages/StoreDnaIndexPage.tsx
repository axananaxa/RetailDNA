import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, History, ScanSearch } from "lucide-react";
import { useOutlets } from "@/hooks/queries";
import { useT } from "@/i18n";
import { STORAGE } from "@/config/storage";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/DataTable";
import { ErrorState } from "@/components/States";
import { KindBadge } from "@/components/KindBadge";
import { OutletCombobox } from "@/features/outlets/OutletCombobox";
import { fmtMoneyCompact, fmtNumber } from "@/utils/format";
import { arr } from "@/utils/data";
import type { OutletRow } from "@/types/api";
import { dlLocality, dlType } from "@/i18n/data";

function readLast(): string | null {
  try {
    return localStorage.getItem(STORAGE.lastOutlet);
  } catch {
    return null;
  }
}

/** Entry point for "Store DNA": pick an outlet (or continue with the last one). */
export default function StoreDnaIndexPage() {
  const t = useT();
  const navigate = useNavigate();
  const last = readLast();
  const top = useOutlets({ sort: "potential_amount", order: "desc", page: 1, page_size: 10 });
  const go = (id: string) => navigate(`/outlets/${encodeURIComponent(id)}`);

  const columns: Column<OutletRow>[] = [
    {
      key: "id",
      header: t("outlets.colId"),
      cell: (r) => (
        <span className="flex items-center gap-1.5 font-semibold">
          {r.outlet_id}
          {r.is_key_account && <Badge tone="slate">KA</Badge>}
        </span>
      ),
    },
    { key: "type", header: t("outlets.colType"), cell: (r) => <span className="text-ink-soft">{dlType(r.type)}</span> },
    { key: "loc", header: t("outlets.colTerritory"), hideBelow: "md", cell: (r) => <span className="text-ink-soft">{dlLocality(r.locality)}</span> },
    { key: "amount", header: t("outlets.colAmount"), align: "right", cell: (r) => fmtMoneyCompact(r.amount_month) },
    { key: "skus", header: t("outlets.colSkus"), align: "right", hideBelow: "sm", cell: (r) => fmtNumber(r.n_skus) },
    {
      key: "pot",
      header: t("outlets.colPotential"),
      align: "right",
      cell: (r) => <span className="font-semibold text-forecast-strong">{fmtMoneyCompact(r.potential_amount)}</span>,
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader title={t("nav.storeDna")} subtitle={t("outlet.indexSubtitle")} />
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="flex items-center gap-4 lg:w-[340px]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong">
              <ScanSearch className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <div className="text-[16px] font-semibold text-ink">{t("outlet.pickTitle")}</div>
              <div className="text-[13px] text-ink-muted">{t("outlet.pickText")}</div>
            </div>
          </div>
          <OutletCombobox className="w-full lg:max-w-md" inputClassName="h-10" autoFocus onSelect={(o) => go(o.outlet_id)} ariaLabel={t("common.selectOutlet")} />
          {last && (
            <Link to={`/outlets/${encodeURIComponent(last)}`} className={buttonClass("secondary", "lg", "lg:ml-auto")}>
              <History className="h-4 w-4 text-ink-faint" aria-hidden />
              <span className="text-ink-muted">{t("outlet.lastViewed")}:</span> {last}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          )}
        </div>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title={t("outlet.topPotentialTitle")} subtitle={t("outlet.topPotentialSubtitle")} actions={<KindBadge kind="forecast" />} className="pb-4" />
        {top.error && !top.data ? (
          <ErrorState error={top.error} onRetry={() => top.refetch()} />
        ) : (
          <DataTable
            columns={columns}
            rows={arr<OutletRow>(top.data?.items)}
            rowKey={(r) => r.outlet_id}
            rowLabel={(r) => t("outlets.open", { id: r.outlet_id })}
            loading={top.isLoading}
            onRowClick={(r) => go(r.outlet_id)}
          />
        )}
      </Card>
    </div>
  );
}
