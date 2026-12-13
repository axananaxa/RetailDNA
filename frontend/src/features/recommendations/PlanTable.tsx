import { Link } from "react-router-dom";
import type { PlanRow } from "@/types/api";
import { useT } from "@/i18n";
import { DataTable, type Column, type SortState } from "@/components/DataTable";
import { RiskBadge } from "@/components/RiskBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/States";
import { Tooltip } from "@/components/ui/tooltip";
import { fmtDate, fmtMoneyCompact, fmtNumber, fmtQty } from "@/utils/format";
import { dlGroup, dlType } from "@/i18n/data";

/** Table of plan rows (current / do_not_sell / verify). */
export function PlanTable({
  rows,
  sort,
  onSort,
  showAction = false,
  showRep = false,
  empty,
}: {
  rows: PlanRow[];
  sort?: SortState;
  onSort?: (s: SortState) => void;
  showAction?: boolean;
  showRep?: boolean;
  empty?: React.ReactNode;
}) {
  const t = useT();
  const columns: Column<PlanRow>[] = [
    {
      key: "outlet",
      header: t("common.outlet"),
      sortKey: "outlet_id",
      cell: (r) => (
        <div className="min-w-[110px]">
          <Link to={`/outlets/${encodeURIComponent(r.outlet_id)}`} className="link font-semibold" onClick={(e) => e.stopPropagation()}>
            {r.outlet_id}
          </Link>
          <div className="text-[11.5px] text-ink-muted">
            {dlType(r.outlet_type)}
            {showRep && r.rep_id ? ` · ${r.rep_id}` : ""}
          </div>
        </div>
      ),
    },
    {
      key: "product",
      header: t("common.product"),
      sortKey: "sku_name",
      cell: (r) => (
        <div className="min-w-[160px]">
          <Link to={`/products/${encodeURIComponent(r.sku_id)}`} className="font-medium text-ink hover:text-primary-strong">
            {r.sku_name}
          </Link>
          <div className="text-[11.5px] text-ink-muted">{dlGroup(r.group)}</div>
        </div>
      ),
    },
    ...(showAction ? [{ key: "action", header: t("common.action"), cell: (r: PlanRow) => <StatusBadge status={r.action} /> }] : []),
    { key: "units", header: `${t("common.unitsShort")}${t("common.perMonthShort")}`, sortKey: "units", align: "right", cell: (r) => fmtQty(r.units) },
    { key: "amount", header: `₸${t("common.perMonthShort")}`, sortKey: "amount_kzt", align: "right", cell: (r) => <span className="font-medium">{fmtMoneyCompact(r.amount_kzt)}</span> },
    { key: "risk", header: t("common.risk"), sortKey: "risk", cell: (r) => <RiskBadge risk={r.risk} /> },
    { key: "last", header: t("common.lastShipment"), sortKey: "last_shipment", hideBelow: "lg", cell: (r) => <span className="tabular-nums text-ink-soft">{fmtDate(r.last_shipment)}</span> },
    { key: "nship", header: t("common.nShipments"), sortKey: "n_shipments", align: "right", hideBelow: "xl", cell: (r) => (r.n_shipments == null ? "—" : fmtNumber(r.n_shipments)) },
    {
      key: "reason",
      header: t("common.reason"),
      hideBelow: "md",
      cell: (r) => (
        <div className="max-w-[380px]">
          {/* commercial state (optional, API_COMMERCIAL.md §3a): e.g. «Проверить причину отсутствия заказов» */}
          {r.commercial_state_ru && (
            <span className="mb-0.5 inline-block rounded bg-subtle px-1.5 text-[11.5px] font-medium leading-[18px] text-ink-soft" data-commercial-state={r.commercial_state ?? ""}>
              {r.commercial_state_ru}
            </span>
          )}
          <Tooltip content={r.reason && r.reason.length > 70 ? r.reason : undefined}>
            <span className="line-clamp-2 text-[13px] leading-[18px] text-ink-soft">{r.reason || "—"}</span>
          </Tooltip>
        </div>
      ),
    },
  ];
  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(r, i) => `${r.outlet_id}-${r.sku_id}-${i}`}
      sort={sort}
      onSort={onSort}
      dense
      empty={empty ?? <EmptyState title={t("recs.empty")} compact />}
    />
  );
}
