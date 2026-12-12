import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, History, ScanSearch } from "lucide-react";
import { useOutlets } from "@/hooks/queries";
import { useT } from "@/i18n";
import { STORAGE } from "@/config/storage";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/DataTable";
import { ErrorState } from "@/components/States";
import { KindBadge } from "@/components/KindBadge";
import { OutletCombobox } from "@/features/outlets/OutletCombobox";
import { fmtMoneyCompact, fmtNumber } from "@/utils/format";
import { arr } from "@/utils/data";
import type { OutletRow } from "@/types/api";

/** Entry point for "Store DNA": pick an outlet (or continue with the last one). */
export default function StoreDnaIndexPage() {
  const t = useT();
  const navigate = useNavigate();
  const last = localStorage.getItem(STORAGE.lastOutlet);
  const top = useOutlets({ sort: "potential_amount", order: "desc", page: 1, page_size: 10 });
  const go = (id: string) => navigate(`/outlets/${encodeURIComponent(id)}`);

  const columns: Column<OutletRow>[] = [
    {
      key: "id",
      header: t("outlets.colId"),
      cell: (r) => (
        <span className="flex items-center gap-1.5 font-medium">
          {r.outlet_id}
          {r.is_key_account && <Badge tone="secondary">KA</Badge>}
        </span>
      ),
    },
    { key: "type", header: t("outlets.colType"), cell: (r) => r.type },
    { key: "loc", header: t("outlets.colLocality"), hideBelow: "md", cell: (r) => <span className="text-ink-soft">{r.locality}</span> },
    { key: "amount", header: t("outlets.colAmount"), align: "right", cell: (r) => fmtMoneyCompact(r.amount_month) },
    { key: "skus", header: t("outlets.colSkus"), align: "right", cell: (r) => fmtNumber(r.n_skus) },
    { key: "pot", header: t("outlets.colPotential"), align: "right", cell: (r) => <span className="font-medium text-primary-strong">{fmtMoneyCompact(r.potential_amount)}</span> },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title={t("nav.storeDna")} subtitle={t("outlet.dnaSubtitle")} />
      <Card className="p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-primary-soft p-2.5 text-primary">
              <ScanSearch className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[14px] font-semibold text-ink">{t("common.selectOutlet")}</div>
              <div className="text-[12.5px] text-ink-muted">{t("common.typeToSearch")}</div>
            </div>
          </div>
          <OutletCombobox className="w-full md:max-w-md" autoFocus onSelect={(o) => go(o.outlet_id)} />
          {last && (
            <Link
              to={`/outlets/${encodeURIComponent(last)}`}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong px-3 text-[13px] font-medium text-ink hover:bg-canvas md:ml-auto"
            >
              <History className="h-4 w-4 text-ink-faint" /> {last} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </Card>
      <Card className="overflow-hidden">
        <CardHeader title={t("outlet.topPotentialTitle")} subtitle={t("outlet.topPotentialSubtitle")} actions={<KindBadge kind="forecast" />} className="pb-3" />
        {top.error && !top.data ? (
          <ErrorState error={top.error} onRetry={() => top.refetch()} />
        ) : (
          <DataTable columns={columns} rows={arr<OutletRow>(top.data?.items)} rowKey={(r) => r.outlet_id} loading={top.isLoading} onRowClick={(r) => go(r.outlet_id)} />
        )}
      </Card>
    </div>
  );
}
