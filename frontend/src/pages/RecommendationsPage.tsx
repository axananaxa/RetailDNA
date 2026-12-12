import { useEffect, useMemo, useState } from "react";
import { Download, Loader2, Wallet, Sparkles, Ban, PackageSearch, Store, FilterX } from "lucide-react";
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

type Tab = "new" | "current" | "dns" | "verify";
const PAGE = 25;

function sortRows<T extends object>(rows: T[], s: SortState): T[] {
  return sortBy(rows, (r) => {
    const v = (r as Record<string, unknown>)[s.sort];
    if (s.sort === "risk") return v == null ? null : RISK_ORDER[String(v)] ?? null;
    return v as number | string | null;
  }, s.order);
}

export default function RecommendationsPage() {
  const t = useT();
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
    <div className="space-y-4">
      <PageHeader
        title={t("recs.title")}
        subtitle={t("recs.subtitle")}
        actions={
          <>
            <SearchSelect
              className="w-[280px]"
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
      {exportError && <div className="rounded-lg border border-risk-high/30 bg-risk-high-soft px-3 py-2 text-[12.5px] text-risk-high">{exportError}</div>}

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
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <KpiCard loading={!r} icon={<Store className="h-4 w-4" />} label={t("recs.kpiOutlets")} value={r?.n_outlets} format={(n) => fmtNumber(n)} sub={r ? `${t("common.supervisor")}: ${r.supervisor_id}` : undefined} />
            <KpiCard loading={!r} icon={<Wallet className="h-4 w-4" />} kind="historical" label={t("recs.kpiCurrent")} value={r?.current_amount} format={fmtMoneyCompact} sub={r ? `${fmtUnits(r.current_units, true)} · ${fmtKg(r.current_kg)}` : undefined} />
            <KpiCard
              loading={!r}
              accent="forecast"
              icon={<Sparkles className="h-4 w-4" />}
              kind="forecast"
              label={t("recs.kpiNew")}
              value={r?.new_amount}
              format={fmtMoneyCompact}
              sub={
                r ? (
                  <span className="inline-flex items-center gap-1.5">
                    {fmtNumber(r.n_new)} · {fmtUnits(r.new_units, true)}
                    {r.risk && (
                      <>
                        <Badge tone="low">{fmtNumber(r.risk.low)}</Badge>
                        <Badge tone="medium">{fmtNumber(r.risk.medium)}</Badge>
                        <Badge tone="high">{fmtNumber(r.risk.high)}</Badge>
                      </>
                    )}
                  </span>
                ) : undefined
              }
            />
            <KpiCard loading={!r} accent="risk" icon={<Ban className="h-4 w-4" />} label={t("recs.kpiDns")} value={r?.n_dns} format={(n) => fmtNumber(n)} />
            <KpiCard
              loading={!r}
              icon={<PackageSearch className="h-4 w-4" />}
              label={t("recs.kpiVerify")}
              value={r?.n_verify}
              format={(n) => fmtNumber(n)}
            />
          </div>

          <Tabs value={tab} onValueChange={(v) => set({ tab: v === "new" ? null : v })}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <TabsList>
                <TabsTrigger value="new">
                  {t("recs.tabNew")} <Badge tone="primary">{newRows.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="current">
                  {t("recs.tabCurrent")} <Badge tone="historical">{current.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="dns">
                  {t("recs.tabDns")} <Badge tone="high">{dns.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="verify">
                  {t("recs.tabVerify")} <Badge tone="medium">{verify.length}</Badge>
                </TabsTrigger>
              </TabsList>
              <div className="flex flex-wrap items-center gap-2">
                <Select className="w-[170px]" aria-label={t("recs.filterGroup")} placeholder={`${t("recs.filterGroup")}: ${t("common.all").toLowerCase()}`} options={groups.map((g) => ({ value: g, label: g }))} value={group} onValueChange={setGroup} />
                <Select
                  className="w-[140px]"
                  aria-label={t("recs.filterRisk")}
                  placeholder={`${t("recs.filterRisk")}: ${t("common.any").toLowerCase()}`}
                  options={(["low", "medium", "high"] as const).map((x) => ({ value: x, label: t(`risk.${x}`) }))}
                  value={risk}
                  onValueChange={setRisk}
                />
                <Select className="w-[150px]" aria-label={t("recs.filterType")} placeholder={`${t("recs.filterType")}: ${t("common.all").toLowerCase()}`} options={types.map((x) => ({ value: x, label: x }))} value={otype} onValueChange={setOtype} />
                <Select
                  className="w-[150px]"
                  aria-label={t("recs.sortBy")}
                  options={sortOptions}
                  value={`${sort.sort}:${sort.order}`}
                  onValueChange={(v) => {
                    const [s, o] = v.split(":");
                    setSort({ sort: s, order: o === "asc" ? "asc" : "desc" });
                  }}
                />
                {anyFilter && (
                  <Button
                    variant="ghost"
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
                    <div className="flex items-center justify-between px-4 py-2.5 text-[12.5px] text-ink-muted">
                      <span>{t("recs.tabNew")}</span>
                      <KindBadge kind="forecast" />
                    </div>
                    {rep.isLoading ? <TableSkeleton rows={8} /> : <RecommendationList items={filteredNew} empty={<EmptyState title={anyFilter ? t("common.emptyFiltered") : t("recs.empty")} compact />} />}
                  </Card>
                </TabsContent>
                {(["current", "dns", "verify"] as const).map((k) => (
                  <TabsContent key={k} value={k}>
                    <Card className="overflow-hidden">
                      <div className="flex items-center justify-between px-4 py-2.5 text-[12.5px] text-ink-muted">
                        <span>
                          {k === "current" ? t("recs.tabCurrent") : k === "dns" ? t("riskPage.desc_do_not_sell") : t("riskPage.desc_verify")}
                        </span>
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
