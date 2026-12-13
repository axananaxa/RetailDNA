import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Ban, FilterX, PlusCircle, Search } from "lucide-react";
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
import { Tooltip } from "@/components/ui/tooltip";
import { DataTable, type Column } from "@/components/DataTable";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState } from "@/components/States";
import { KindBadge } from "@/components/KindBadge";
import { Footnote } from "@/components/Footnote";
import { fmtMoneyCompact, fmtNumber, fmtQty } from "@/utils/format";
import { arr, capitalize } from "@/utils/data";
import { cn } from "@/utils/cn";
import type { OutletQuery, OutletRow, RepRef } from "@/types/api";
import { dlGroup, dlLocality, dlType } from "@/i18n/data";
import { HelpTip } from "@/components/HelpTip";

const FILTER_KEYS = ["type", "district", "locality", "rep_id", "supervisor_id", "group", "key_account", "is_new"] as const;

function Toggle({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "h-9 rounded-md border px-3 text-[13px] font-medium transition-colors duration-150",
        active ? "border-primary/60 bg-primary-soft text-primary-strong" : "border-line-strong bg-surface text-ink-soft hover:border-ink-faint hover:bg-subtle",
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
  const opt = (xs: string[] | undefined, label: (x: string) => string = capitalize) => arr<string>(xs).map((x) => ({ value: x, label: label(x) }));
  const activeFilters = FILTER_KEYS.filter((k) => !!get(k)).length + (get("search") ? 1 : 0);
  const reset = () => {
    setSearchText("");
    clear(["sort", "order", "page_size"]);
  };
  const all = t("common.all").toLowerCase();

  const columns: Column<OutletRow>[] = [
    {
      key: "id",
      header: t("outlets.colId"),
      sortKey: "outlet_id",
      cell: (r) => (
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-ink">{r.outlet_id}</span>
          {r.is_key_account && <Badge tone="slate">KA</Badge>}
          {r.is_new && <Badge tone="primary">{t("common.newOutlet")}</Badge>}
        </div>
      ),
    },
    { key: "type", header: t("outlets.colType"), sortKey: "type", cell: (r) => <span className="text-ink-soft">{dlType(r.type)}</span> },
    {
      key: "loc",
      header: t("outlets.colTerritory"),
      sortKey: "locality",
      hideBelow: "lg",
      cell: (r) => (
        <div className="max-w-[200px] truncate">
          <span className="text-ink-soft">{dlLocality(r.locality)}</span>
          {r.district && <span className="text-ink-muted"> · {r.district}</span>}
        </div>
      ),
    },
    { key: "rep", header: t("outlets.colRep"), sortKey: "rep_name", hideBelow: "xl", cell: (r) => <span className="text-ink-soft">{r.rep_name}</span> },
    { key: "skus", header: t("outlets.colSkus"), sortKey: "n_skus", align: "right", hideBelow: "sm", cell: (r) => fmtNumber(r.n_skus) },
    {
      key: "amount",
      header: t("outlets.colAmount"),
      sortKey: "amount_month",
      align: "right",
      cell: (r) => <span className="font-semibold">{fmtMoneyCompact(r.amount_month)}</span>,
    },
    { key: "units", header: t("outlets.colUnits"), sortKey: "units_month", align: "right", hideBelow: "2xl", cell: (r) => fmtQty(r.units_month) },
    { key: "top", header: t("outlets.colTopGroup"), sortKey: "top_group", hideBelow: "2xl", cell: (r) => <span className="text-ink-soft">{r.top_group ? dlGroup(r.top_group) : "—"}</span> },
    {
      key: "pot",
      header: t("outlets.colPotential"),
      sortKey: "potential_amount",
      align: "right",
      cell: (r) => <span className="font-semibold text-forecast-strong">{fmtMoneyCompact(r.potential_amount)}</span>,
    },
    {
      key: "signals",
      header: t("outlets.colSignals"),
      sortKey: "n_dns",
      hideBelow: "md",
      cell: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {r.n_opportunities > 0 && (
            <Tooltip content={t("outlets.sigOppHint")}>
              <Badge tone="success" tabIndex={0}>
                <PlusCircle className="h-3.5 w-3.5" aria-hidden />
                {t("outlets.sigOpp", { n: fmtNumber(r.n_opportunities) })}
              </Badge>
            </Tooltip>
          )}
          {r.n_dns > 0 && (
            <Tooltip content={t("outlets.sigDnsHint")}>
              <Badge tone="danger" tabIndex={0}>
                <Ban className="h-3.5 w-3.5" aria-hidden />
                {t("outlets.sigDns", { n: fmtNumber(r.n_dns) })}
              </Badge>
            </Tooltip>
          )}
          {r.n_opportunities <= 0 && r.n_dns <= 0 && <span className="text-[12.5px] text-ink-muted">{t("outlets.sigNone")}</span>}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title={t("outlets.title")}
        subtitle={t("outlets.subtitle")}
        actions={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <KindBadge kind="historical" /> {t("outlets.colAmount")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <KindBadge kind="forecast" /> {t("outlets.colPotential")}
            </span>
          </div>
        }
      />

      <Card className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="text-[13px] font-semibold text-ink">{t("common.filters")}</span>
          <div className="flex items-center gap-3">
            {data && (
              <span className="text-[13px] tabular-nums text-ink-muted" aria-live="polite">
                {t("outlets.found", { n: fmtNumber(data.total) })}
              </span>
            )}
            {activeFilters > 0 && (
              <Button variant="tertiary" size="sm" onClick={reset}>
                <FilterX className="h-4 w-4" aria-hidden /> {t("common.resetFilters")}
              </Button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
          <Input
            className="sm:col-span-2 lg:col-span-1"
            icon={<Search className="h-4 w-4" />}
            placeholder={t("outlets.searchPlaceholder")}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            aria-label={t("outlets.searchPlaceholder")}
          />
          <Select aria-label={t("common.type")} placeholder={`${t("common.type")}: ${all}`} options={opt(f?.types, dlType)} value={get("type")} onValueChange={(v) => set({ type: v }, { resetPage: true })} />
          <Select aria-label={t("common.district")} placeholder={`${t("common.district")}: ${all}`} options={opt(f?.districts)} value={get("district")} onValueChange={(v) => set({ district: v }, { resetPage: true })} />
          <Select aria-label={t("common.locality")} placeholder={`${t("common.locality")}: ${all}`} options={opt(f?.localities, (x) => capitalize(dlLocality(x)))} value={get("locality")} onValueChange={(v) => set({ locality: v }, { resetPage: true })} />
          <Select aria-label={t("common.supervisor")} placeholder={`${t("common.supervisor")}: ${all}`} options={opt(f?.supervisors)} value={supervisorId} onValueChange={(v) => set({ supervisor_id: v, rep_id: null }, { resetPage: true })} />
          <Select aria-label={t("common.rep")} placeholder={`${t("common.rep")}: ${all}`} options={repOptions} value={get("rep_id")} onValueChange={(v) => set({ rep_id: v }, { resetPage: true })} />
          <Select aria-label={t("outlets.colTopGroup")} placeholder={`${t("outlets.colTopGroup")}: ${all}`} options={opt(f?.groups, dlGroup)} value={get("group")} onValueChange={(v) => set({ group: v }, { resetPage: true })} />
        </div>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Toggle active={get("key_account") === "1"} onClick={() => set({ key_account: get("key_account") === "1" ? null : "1" }, { resetPage: true })}>
            {t("outlets.keyAccountOnly")}
          </Toggle>
          <HelpTip term="ka" className="self-center" />
          <Toggle active={get("is_new") === "1"} onClick={() => set({ is_new: get("is_new") === "1" ? null : "1" }, { resetPage: true })}>
            {t("outlets.newOnly")}
          </Toggle>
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
              rowLabel={(r) => t("outlets.open", { id: r.outlet_id })}
              loading={isLoading}
              fetching={isFetching && !isLoading}
              sort={{ sort, order }}
              onSort={(s) => set({ sort: s.sort, order: s.order }, { resetPage: true })}
              onRowClick={(r) => navigate(`/outlets/${encodeURIComponent(r.outlet_id)}`)}
              skeletonRows={12}
              maxHeight={pageSize > 25 ? 760 : undefined}
              empty={
                <EmptyState
                  title={t("common.emptyFiltered")}
                  action={
                    <Button size="sm" onClick={reset}>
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
