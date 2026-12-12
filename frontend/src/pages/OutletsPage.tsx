import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FilterX, Search } from "lucide-react";
import { useOutletFilters, useOutlets } from "@/hooks/queries";
import { useUrlParams } from "@/hooks/useUrlParams";
import { useDebounce } from "@/hooks/useDebounce";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/DataTable";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState } from "@/components/States";
import { KindBadge } from "@/components/KindBadge";
import { Footnote } from "@/components/Footnote";
import { fmtMoneyCompact, fmtNumber, fmtQty } from "@/utils/format";
import { arr } from "@/utils/data";
import { cn } from "@/utils/cn";
import type { OutletQuery, OutletRow, RepRef } from "@/types/api";

const FILTER_KEYS = ["type", "district", "locality", "rep_id", "supervisor_id", "group", "key_account", "is_new"] as const;

function Toggle({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "h-9 rounded-lg border px-3 text-[13px] font-medium transition-colors",
        active ? "border-primary/50 bg-primary-soft text-primary-strong" : "border-line-strong bg-surface text-ink-soft hover:bg-canvas",
      )}
    >
      {children}
    </button>
  );
}

export default function OutletsPage() {
  const t = useT();
  const navigate = useNavigate();
  const { get, set, clear } = useUrlParams();
  const filters = useOutletFilters();

  const [searchText, setSearchText] = useState(get("search"));
  const debounced = useDebounce(searchText, 300);
  useEffect(() => {
    if (debounced !== get("search")) set({ search: debounced }, { resetPage: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const page = Math.max(1, Number(get("page", "1")) || 1);
  const pageSize = Math.min(200, Math.max(10, Number(get("page_size", "25")) || 25));
  const sort = get("sort", "amount_month");
  const order = (get("order", "desc") === "asc" ? "asc" : "desc") as "asc" | "desc";

  const query: OutletQuery = useMemo(
    () => ({
      search: get("search") || undefined,
      type: get("type") || undefined,
      district: get("district") || undefined,
      locality: get("locality") || undefined,
      rep_id: get("rep_id") || undefined,
      supervisor_id: get("supervisor_id") || undefined,
      group: get("group") || undefined,
      key_account: get("key_account") === "1" ? "1" : undefined,
      is_new: get("is_new") === "1" ? "1" : undefined,
      sort,
      order,
      page,
      page_size: pageSize,
    }),
    [get, sort, order, page, pageSize],
  );
  const { data, isLoading, isFetching, error, refetch } = useOutlets(query);

  const f = filters.data;
  const reps = arr<RepRef>(f?.reps);
  const supervisorId = get("supervisor_id");
  const repOptions = reps
    .filter((r) => !supervisorId || r.supervisor_id === supervisorId)
    .map((r) => ({ value: r.rep_id, label: `${r.rep_name} (${r.rep_id})` }));
  const opt = (xs: string[] | undefined) => arr<string>(xs).map((x) => ({ value: x, label: x }));
  const activeFilters = FILTER_KEYS.filter((k) => !!get(k)).length + (get("search") ? 1 : 0);

  const columns: Column<OutletRow>[] = [
    {
      key: "id",
      header: t("outlets.colId"),
      sortKey: "outlet_id",
      cell: (r) => (
        <div className="flex items-center gap-1.5">
          <span className="font-medium text-ink">{r.outlet_id}</span>
          {r.is_key_account && <Badge tone="secondary">KA</Badge>}
          {r.is_new && <Badge tone="primary">{t("common.newOutlet")}</Badge>}
        </div>
      ),
    },
    { key: "type", header: t("outlets.colType"), sortKey: "type", cell: (r) => <span className="text-ink-soft">{r.type}</span> },
    {
      key: "loc",
      header: t("outlets.colLocality"),
      sortKey: "locality",
      hideBelow: "lg",
      cell: (r) => (
        <div className="max-w-[200px] truncate">
          <span className="text-ink-soft">{r.locality}</span>
          <span className="text-ink-faint"> · {r.district}</span>
        </div>
      ),
    },
    { key: "rep", header: t("outlets.colRep"), sortKey: "rep_name", hideBelow: "xl", cell: (r) => <span className="text-ink-soft">{r.rep_name}</span> },
    { key: "skus", header: t("outlets.colSkus"), sortKey: "n_skus", align: "right", cell: (r) => fmtNumber(r.n_skus) },
    { key: "amount", header: t("outlets.colAmount"), sortKey: "amount_month", align: "right", cell: (r) => <span className="font-medium">{fmtMoneyCompact(r.amount_month)}</span> },
    { key: "units", header: t("outlets.colUnits"), sortKey: "units_month", align: "right", hideBelow: "md", cell: (r) => fmtQty(r.units_month) },
    { key: "top", header: t("outlets.colTopGroup"), sortKey: "top_group", hideBelow: "2xl", cell: (r) => <span className="text-ink-soft">{r.top_group ?? "—"}</span> },
    {
      key: "pot",
      header: t("outlets.colPotential"),
      sortKey: "potential_amount",
      align: "right",
      cell: (r) => <span className="font-medium text-primary-strong">{fmtMoneyCompact(r.potential_amount)}</span>,
    },
    { key: "opp", header: t("outlets.colOpp"), sortKey: "n_opportunities", align: "right", hideBelow: "xl", cell: (r) => fmtNumber(r.n_opportunities) },
    {
      key: "dns",
      header: t("outlets.colDns"),
      sortKey: "n_dns",
      align: "right",
      hideBelow: "lg",
      cell: (r) => <span className={r.n_dns > 0 ? "font-medium text-risk-high" : "text-ink-faint"}>{fmtNumber(r.n_dns)}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("outlets.title")}
        subtitle={t("outlets.subtitle")}
        badges={
          data ? (
            <Badge tone="neutral" className="tabular-nums">
              {t("outlets.found", { n: fmtNumber(data.total) })}
            </Badge>
          ) : undefined
        }
        actions={
          <div className="flex items-center gap-1.5 text-[12px] text-ink-muted">
            <KindBadge kind="historical" /> {t("outlets.colAmount")}
            <KindBadge kind="forecast" className="ml-2" /> {t("outlets.colPotential")}
          </div>
        }
      />

      <Card className="p-3">
        <div className="flex flex-wrap items-end gap-2">
          <Input
            className="w-full sm:w-[220px]"
            icon={<Search className="h-4 w-4" />}
            placeholder={t("outlets.searchPlaceholder")}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            aria-label={t("outlets.searchPlaceholder")}
          />
          <Select className="w-[150px]" aria-label={t("common.type")} placeholder={`${t("common.type")}: ${t("common.all").toLowerCase()}`} options={opt(f?.types)} value={get("type")} onValueChange={(v) => set({ type: v }, { resetPage: true })} />
          <Select className="w-[160px]" aria-label={t("common.district")} placeholder={`${t("common.district")}: ${t("common.all").toLowerCase()}`} options={opt(f?.districts)} value={get("district")} onValueChange={(v) => set({ district: v }, { resetPage: true })} />
          <Select className="w-[200px]" aria-label={t("common.locality")} placeholder={`${t("common.locality")}: ${t("common.all").toLowerCase()}`} options={opt(f?.localities)} value={get("locality")} onValueChange={(v) => set({ locality: v }, { resetPage: true })} />
          <Select className="w-[150px]" aria-label={t("common.supervisor")} placeholder={`${t("common.supervisor")}: ${t("common.all").toLowerCase()}`} options={opt(f?.supervisors)} value={supervisorId} onValueChange={(v) => set({ supervisor_id: v, rep_id: null }, { resetPage: true })} />
          <Select className="w-[190px]" aria-label={t("common.rep")} placeholder={`${t("common.rep")}: ${t("common.all").toLowerCase()}`} options={repOptions} value={get("rep_id")} onValueChange={(v) => set({ rep_id: v }, { resetPage: true })} />
          <Select className="w-[190px]" aria-label={t("outlets.colTopGroup")} placeholder={`${t("outlets.colTopGroup")}: ${t("common.all").toLowerCase()}`} options={opt(f?.groups)} value={get("group")} onValueChange={(v) => set({ group: v }, { resetPage: true })} />
          <Toggle active={get("key_account") === "1"} onClick={() => set({ key_account: get("key_account") === "1" ? null : "1" }, { resetPage: true })}>
            {t("outlets.keyAccountOnly")}
          </Toggle>
          <Toggle active={get("is_new") === "1"} onClick={() => set({ is_new: get("is_new") === "1" ? null : "1" }, { resetPage: true })}>
            {t("outlets.newOnly")}
          </Toggle>
          {activeFilters > 0 && (
            <Button
              variant="ghost"
              onClick={() => {
                setSearchText("");
                clear(["sort", "order", "page_size"]);
              }}
            >
              <FilterX className="h-4 w-4" /> {t("common.resetFilters")}
            </Button>
          )}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {error && !data ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={arr<OutletRow>(data?.items)}
              rowKey={(r) => r.outlet_id}
              loading={isLoading}
              fetching={isFetching && !isLoading}
              sort={{ sort, order }}
              onSort={(s) => set({ sort: s.sort, order: s.order }, { resetPage: true })}
              onRowClick={(r) => navigate(`/outlets/${encodeURIComponent(r.outlet_id)}`)}
              skeletonRows={12}
              empty={
                <EmptyState
                  title={t("common.emptyFiltered")}
                  action={
                    <Button
                      size="sm"
                      onClick={() => {
                        setSearchText("");
                        clear(["sort", "order", "page_size"]);
                      }}
                    >
                      {t("common.resetFilters")}
                    </Button>
                  }
                />
              }
            />
            {data && data.total > 0 && (
              <Pagination
                page={page}
                pageSize={pageSize}
                total={data.total}
                onPage={(p) => set({ page: p })}
                onPageSize={(s) => set({ page_size: s }, { resetPage: true })}
              />
            )}
          </>
        )}
      </Card>
      <Footnote />
    </div>
  );
}
