import { useEffect, useMemo, useState } from "react";
import { Download, Loader2, Wallet, PlusCircle, Ban, PackageSearch, PackageCheck, Store, FilterX, Info } from "lucide-react";
import { useRep, useReps } from "@/hooks/queries";
import { useUrlParams } from "@/hooks/useUrlParams";
import { useT } from "@/i18n";
import { api, downloadFile } from "@/services/api";
import { PageHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SearchSelect } from "@/components/SearchSelect";
import { Pagination } from "@/components/Pagination";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/States";
import { KindBadge } from "@/components/KindBadge";
import { Footnote } from "@/components/Footnote";
import type { SortState } from "@/components/DataTable";
import { RecommendationList } from "@/features/recommendations/RecommendationList";
import { PlanTable } from "@/features/recommendations/PlanTable";
import { fmtKg, fmtMoneyCompact, fmtNumber, fmtUnits } from "@/utils/format";
import { arr, RISK_ORDER, sortBy, uniq } from "@/utils/data";
import type { PlanRow, Recommendation, RepRow } from "@/types/api";
import { dlGroup, dlType } from "@/i18n/data";
import { usePeriods } from "@/hooks/usePeriods";

type Tab = "new" | "current" | "dns" | "verify";
const PAGE = 25;
const MAX_NEW = 15;

function TabCount({ n, tone }: { n: number; tone: "success" | "slate" | "danger" | "warning" }) {
  const cls = {
    success: "bg-success-soft text-success-strong",
    slate: "bg-ink/[0.06] text-ink-soft",
    danger: "bg-danger-soft text-danger-strong",
    warning: "bg-warning-soft text-warning-strong",
  }[tone];
  return <span className={`inline-flex h-5 min-w-[22px] items-center justify-center rounded-full px-1.5 text-[11.5px] font-semibold tabular-nums ${cls}`}>{n}</span>;
}

function sortRows<T extends object>(rows: T[], s: SortState): T[] {
  return sortBy(rows, (r) => {
    const v = (r as Record<string, unknown>)[s.sort];
    if (s.sort === "risk") return v == null ? null : RISK_ORDER[String(v)] ?? null;
    return v as number | string | null;
  }, s.order);
}

export default function RecommendationsPage() {
  const t = useT();
  const periods = usePeriods();
  const { get, set } = useUrlParams();
  const reps = useReps();
  const repId = get("rep_id");
  const tab = (["new", "current", "dns", "verify"].includes(get("tab")) ? get("tab") : "new") as Tab;
  const rep = useRep(repId || undefined);

  const [group, setGroup] = useState("");
  const [risk, setRisk] = useState("");
  const [otype, setOtype] = useState("");
  const [sort, setSort] = useState<SortState>({ sort: "rank", order: "asc" });
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const repList = arr<RepRow>(reps.data);
  // Open the first rep by default so the page is immediately useful.
  useEffect(() => {
    if (!repId && repList.length) set({ rep_id: [...repList].sort((a, b) => a.rep_id.localeCompare(b.rep_id, "ru", { numeric: true }))[0].rep_id });
  }, [repId, repList, set]);

  useEffect(() => {
    setPage(1);
  }, [repId, tab, group, risk, otype, sort]);
  useEffect(() => {
    setSort(tab === "new" ? { sort: "rank", order: "asc" } : { sort: "amount_kzt", order: "desc" });
  }, [tab]);

  const d = rep.data;
  const r = d?.rep ?? repList.find((x) => x.rep_id === repId);
  const newRows = arr<Recommendation>(d?.new);
  const current = arr<PlanRow>(d?.current);
  const dns = arr<PlanRow>(d?.do_not_sell);
  const verify = arr<PlanRow>(d?.verify);

  const all = [...newRows, ...current, ...dns, ...verify] as (Recommendation | PlanRow)[];
  const groups = uniq(all.map((x) => x.group).filter(Boolean)).sort((a, b) => a.localeCompare(b, "ru"));
  const types = uniq(all.map((x) => x.outlet_type).filter(Boolean)).sort((a, b) => a.localeCompare(b, "ru"));

  const match = (x: { group: string; outlet_type: string; risk: string | null }) =>
    (!group || x.group === group) && (!risk || x.risk === risk) && (!otype || x.outlet_type === otype);

  const filteredNew = useMemo(() => sortRows(newRows.filter(match), sort), [newRows, group, risk, otype, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const planRows = tab === "current" ? current : tab === "dns" ? dns : tab === "verify" ? verify : [];
  const filteredPlan = useMemo(() => sortRows(planRows.filter(match), sort), [planRows, group, risk, otype, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const pagedPlan = filteredPlan.slice((page - 1) * PAGE, page * PAGE);
  const anyFilter = !!(group || risk || otype);

  const repOptions = useMemo(
    () =>
      [...repList]
        .sort((a, b) => a.supervisor_id.localeCompare(b.supervisor_id, "ru", { numeric: true }) || a.rep_name.localeCompare(b.rep_name, "ru"))
        .map((x) => ({ value: x.rep_id, label: x.rep_name || x.rep_id, hint: x.rep_id, group: `${t("common.supervisor")} ${x.supervisor_id}` })),
    [repList, t],
  );

  const onExport = async () => {
    if (!repId) return;
    setExporting(true);
    setExportError(null);
    try {
      await downloadFile(api.repExportUrl(repId), `plan_${repId}.csv`);
    } catch (e) {
      setExportError((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const sortOptions =
    tab === "new"
      ? [
          { value: "rank:asc", label: t("recs.sortRank") },
          { value: "expected_value_kzt:desc", label: t("recs.sortValue") },
          { value: "amount_kzt:desc", label: t("recs.sortAmount") },
          { value: "units:desc", label: t("recs.sortUnits") },
          { value: "risk:asc", label: t("recs.sortRisk") },
        ]
      : [
          { value: "amount_kzt:desc", label: t("recs.sortAmount") },
          { value: "units:desc", label: t("recs.sortUnits") },
          { value: "risk:desc", label: t("recs.sortRisk") },
        ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title={t("recs.title")}
        subtitle={t("recs.subtitle", { month: periods.placement || "—" })}
        actions={
          <>
            <SearchSelect
              className="w-full sm:w-[280px]"
              options={repOptions}
              value={repId}
              onChange={(v) => set({ rep_id: v })}
              placeholder={t("recs.selectRep")}
              loading={reps.isLoading}
              ariaLabel={t("recs.selectRep")}
            />
            <Button variant="primary" onClick={onExport} disabled={!repId || exporting}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {t("common.downloadCsv")}
            </Button>
          </>
        }
      />
      {exportError && (
        <div role="alert" className="rounded-lg border border-danger/25 bg-danger-soft px-4 py-2.5 text-[13px] text-danger-strong">
          {exportError}
        </div>
      )}

      {reps.error && !reps.data ? (
        <Card>
          <ErrorState error={reps.error} onRetry={() => reps.refetch()} />
        </Card>
      ) : !repId ? (
        <Card>
          <EmptyState title={t("recs.noRep")} />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <KpiCard
              loading={!r}
              tone="success"
              icon={<PlusCircle className="h-4 w-4" />}
              kind="forecast"
              label={t("recs.kpiNew")}
              value={r?.new_amount}
              format={fmtMoneyCompact}
              sub={r ? `${fmtNumber(r.n_new)} / ${MAX_NEW} · ${fmtUnits(r.new_units, true)} · ${fmtKg(r.new_kg)}` : undefined}
              className="col-span-2 lg:col-span-1"
            />
            <KpiCard loading={!r} tone="primary" icon={<Wallet className="h-4 w-4" />} kind="historical" label={t("recs.kpiCurrent")} value={r?.current_amount} format={fmtMoneyCompact} sub={r ? `${fmtUnits(r.current_units, true)} · ${fmtKg(r.current_kg)}` : undefined} />
            <KpiCard loading={!r} icon={<Store className="h-4 w-4" />} label={t("recs.kpiOutlets")} value={r?.n_outlets} format={(n) => fmtNumber(n)} sub={r ? `${t("common.supervisor")}: ${r.supervisor_id}` : undefined} />
            <KpiCard loading={!r} tone="danger" icon={<Ban className="h-4 w-4" />} label={t("recs.kpiDns")} value={r?.n_dns} format={(n) => fmtNumber(n)} />
            <KpiCard loading={!r} tone="warning" icon={<PackageSearch className="h-4 w-4" />} label={t("recs.kpiVerify")} value={r?.n_verify} format={(n) => fmtNumber(n)} />
          </div>

          <Tabs value={tab} onValueChange={(v) => set({ tab: v === "new" ? null : v })}>
            <TabsList variant="underline" className="grid grid-cols-2 gap-x-2 md:flex">
              <TabsTrigger value="new">
                <PlusCircle className="h-4 w-4 text-success" aria-hidden />
                {t("recs.tabNew")} <TabCount n={newRows.length} tone="success" />
              </TabsTrigger>
              <TabsTrigger value="current">
                <PackageCheck className="h-4 w-4 text-ink-muted" aria-hidden />
                {t("recs.tabCurrent")} <TabCount n={current.length} tone="slate" />
              </TabsTrigger>
              <TabsTrigger value="dns">
                <Ban className="h-4 w-4 text-danger" aria-hidden />
                {t("recs.tabDns")} <TabCount n={dns.length} tone="danger" />
              </TabsTrigger>
              <TabsTrigger value="verify">
                <PackageSearch className="h-4 w-4 text-warning" aria-hidden />
                {t("recs.tabVerify")} <TabCount n={verify.length} tone="warning" />
              </TabsTrigger>
            </TabsList>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-ink-soft">{t("common.filters")}</span>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <Select className="w-full sm:w-auto sm:min-w-[180px] sm:max-w-[260px]" aria-label={t("recs.filterGroup")} placeholder={`${t("recs.filterGroup")}: ${t("common.all").toLowerCase()}`} options={groups.map((g) => ({ value: g, label: dlGroup(g) }))} value={group} onValueChange={setGroup} />
                <Select
                  className="w-full sm:w-auto sm:min-w-[150px] sm:max-w-[240px]"
                  aria-label={t("recs.filterRisk")}
                  placeholder={`${t("recs.filterRisk")}: ${t("common.any").toLowerCase()}`}
                  options={(["low", "medium", "high"] as const).map((x) => ({ value: x, label: t(`risk.${x}`) }))}
                  value={risk}
                  onValueChange={setRisk}
                />
                <Select className="w-full sm:w-auto sm:min-w-[160px] sm:max-w-[240px]" aria-label={t("recs.filterType")} placeholder={`${t("recs.filterType")}: ${t("common.all").toLowerCase()}`} options={types.map((x) => ({ value: x, label: dlType(x) }))} value={otype} onValueChange={setOtype} />
                <Select
                  className="w-full sm:w-auto sm:min-w-[160px] sm:max-w-[260px]"
                  aria-label={t("recs.sortBy")}
                  highlight={false}
                  options={sortOptions}
                  value={`${sort.sort}:${sort.order}`}
                  onValueChange={(v) => {
                    const [s, o] = v.split(":");
                    setSort({ sort: s, order: o === "asc" ? "asc" : "desc" });
                  }}
                />
                {anyFilter && (
                  <Button
                    variant="tertiary"
                    size="sm"
                    onClick={() => {
                      setGroup("");
                      setRisk("");
                      setOtype("");
                    }}
                  >
                    <FilterX className="h-3.5 w-3.5" /> {t("common.resetFilters")}
                  </Button>
                )}
              </div>
            </div>

            {rep.error && !rep.data ? (
              <Card className="mt-4">
                <ErrorState error={rep.error} onRetry={() => rep.refetch()} />
              </Card>
            ) : (
              <>
                <TabsContent value="new">
                  <Card className="overflow-hidden">
                    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                      <p className="max-w-3xl text-[13px] leading-5 text-ink-soft">{t("recs.descNew")}</p>
                      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                        <Badge tone={newRows.length >= MAX_NEW ? "primary" : "neutral"} className="h-auto min-h-[22px] shrink whitespace-normal py-1 leading-4 tabular-nums">
                          {t("recs.limitNote", { n: newRows.length })}
                        </Badge>
                        <KindBadge kind="forecast" />
                      </div>
                    </div>
                    {rep.isLoading ? <TableSkeleton rows={8} /> : <RecommendationList items={filteredNew} empty={<EmptyState title={anyFilter ? t("common.emptyFiltered") : t("recs.empty")} compact />} />}
                  </Card>
                </TabsContent>
                {(["current", "dns", "verify"] as const).map((k) => (
                  <TabsContent key={k} value={k}>
                    <Card className="overflow-hidden">
                      <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
                        <p className="flex max-w-3xl items-start gap-2 text-[13px] leading-5 text-ink-soft">
                          {k === "dns" ? (
                            <Ban className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
                          ) : k === "verify" ? (
                            <PackageSearch className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
                          ) : (
                            <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden />
                          )}
                          {k === "current" ? t("recs.descCurrent") : k === "dns" ? t("riskPage.desc_do_not_sell") : t("riskPage.desc_verify")}
                        </p>
                        <KindBadge kind="historical" />
                      </div>
                      {rep.isLoading ? (
                        <TableSkeleton rows={8} />
                      ) : (
                        <>
                          <PlanTable
                            rows={pagedPlan}
                            sort={sort}
                            onSort={setSort}
                            empty={<EmptyState title={anyFilter ? t("common.emptyFiltered") : t("recs.empty")} compact />}
                          />
                          {filteredPlan.length > PAGE && <Pagination page={page} pageSize={PAGE} total={filteredPlan.length} onPage={setPage} />}
                        </>
                      )}
                    </Card>
                  </TabsContent>
                ))}
              </>
            )}
          </Tabs>
        </>
      )}
      <Footnote />
    </div>
  );
}
