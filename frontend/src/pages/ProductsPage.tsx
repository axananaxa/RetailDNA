import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, FilterX, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProducts } from "@/hooks/queries";
import { useUrlParams } from "@/hooks/useUrlParams";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DataTable, type Column, type SortState } from "@/components/DataTable";
import { ErrorState, EmptyState } from "@/components/States";
import { KindBadge } from "@/components/KindBadge";
import { Footnote } from "@/components/Footnote";
import { Sparkline } from "@/components/charts/Sparkline";
import { GroupIcon } from "@/components/GroupIcon";
import { fmtKg, fmtMoney, fmtMoneyCompact, fmtNumber, fmtPct, fmtQty, fmtPcs } from "@/utils/format";
import { arr, sortBy, uniq } from "@/utils/data";
import { cn } from "@/utils/cn";
import type { ProductRow } from "@/types/api";
import { CoverageBar, QualityChip } from "@/features/products/ProductBits";
import { dlGroup } from "@/i18n/data";
import { HelpTip } from "@/components/HelpTip";
import { ProductQuickView } from "@/features/products/ProductQuickView";

export default function ProductsPage() {
  const t = useT();
  const navigate = useNavigate();
  const { get, set } = useUrlParams();
  const { data, isLoading, error, refetch } = useProducts();
  const [search, setSearch] = useState(get("q"));
  const group = get("group");
  const sort: SortState = { sort: get("sort", "amount_month"), order: get("order", "desc") === "asc" ? "asc" : "desc" };

  const products = arr<ProductRow>(data);
  const [qv, setQv] = useState<ProductRow | null>(null);
  // Last opened product stays mounted during the close animation.
  const qvRef = useRef<ProductRow | null>(null);
  if (qv) qvRef.current = qv;
  const qvLast = qv ?? qvRef.current;
  const groups = useMemo(() => uniq(products.map((p) => p.group)), [products]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = products.filter(
      (p) => (!group || p.group === group) && (!q || p.name?.toLowerCase().includes(q) || p.sku_id?.toLowerCase().includes(q)),
    );
    return sortBy(filtered, (p) => (p as unknown as Record<string, number | string>)[sort.sort], sort.order);
  }, [products, search, group, sort.sort, sort.order]);

  const columns: Column<ProductRow>[] = [
    {
      key: "name",
      header: t("products.colName"),
      sortKey: "name",
      cell: (p) => (
        <div className="flex min-w-[200px] items-center gap-3">
          <GroupIcon group={p.group} />
          <div className="min-w-0">
            <div className="truncate font-medium text-ink" title={p.name}>{p.name}</div>
            <div className="truncate text-[12px] text-ink-muted">
              {p.sku_id} · {dlGroup(p.group)}
            </div>
          </div>
        </div>
      ),
    },
    { key: "price", header: t("products.colPrice"), sortKey: "price_kzt", align: "right", hideBelow: "lg", cell: (p) => fmtMoney(p.price_kzt) },
    { key: "weight", header: t("products.colWeight"), sortKey: "weight_kg", align: "right", hideBelow: "2xl", cell: (p) => fmtKg(p.weight_kg) },
    { key: "pack", header: t("products.colPack"), sortKey: "min_pack", align: "right", hideBelow: "xl", cell: (p) => fmtPcs(p.min_pack) },
    { key: "cov", header: t("products.colCoverage"), sortKey: "coverage", align: "right", cell: (p) => <CoverageBar value={p.coverage} /> },
    { key: "units", header: t("products.colUnits"), sortKey: "units_month", align: "right", hideBelow: "md", cell: (p) => fmtQty(p.units_month) },
    { key: "amount", header: t("outlets.colAmount"), sortKey: "amount_month", align: "right", cell: (p) => <span className="font-semibold">{fmtMoneyCompact(p.amount_month)}</span> },
    { key: "potOut", header: t("products.colPotOutlets"), sortKey: "potential_outlets", align: "right", hideBelow: "2xl", cell: (p) => <span className="text-forecast-strong">{fmtNumber(p.potential_outlets)}</span> },
    {
      key: "potAmt",
      header: t("products.colPotAmount"),
      sortKey: "potential_amount",
      align: "right",
      cell: (p) => <span className="font-semibold text-forecast-strong">{fmtMoneyCompact(p.potential_amount)}</span>,
    },
    { key: "q", header: t("products.colQuality"), sortKey: "val_logmae", align: "center", hideBelow: "md", cell: (p) => <QualityChip logmae={p.val_logmae} n={p.val_n} /> },
    { key: "trend", header: t("products.colTrend"), hideBelow: "xl", cell: (p) => <Sparkline data={arr<number>(p.trend)} /> },
    {
      key: "qv",
      header: <span className="sr-only">{t("productQv.eyebrow")}</span>,
      align: "right",
      cell: (p) => (
        <Button
          variant="tertiary"
          size="icon-sm"
          className="max-sm:h-11 max-sm:w-11"
          aria-label={t("productQv.quickView", { name: p.name })}
          title={t("productQv.quickView", { name: p.name })}
          aria-haspopup="dialog"
          onClick={(e) => {
            e.stopPropagation();
            setQv(p);
          }}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <Eye className="h-4 w-4" aria-hidden />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title={t("products.title")}
        badges={<HelpTip term="sku" />}
        subtitle={t("products.subtitle")}
        actions={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <KindBadge kind="historical" /> {t("products.colUnits")}, {t("products.colCoverage").toLowerCase()}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <KindBadge kind="forecast" /> {t("products.colPotAmount").toLowerCase()}
            </span>
          </div>
        }
      />
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Input
            className="w-full lg:w-[280px]"
            icon={<Search className="h-4 w-4" />}
            placeholder={t("products.searchPlaceholder")}
            aria-label={t("products.searchPlaceholder")}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              set({ q: e.target.value });
            }}
          />
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("products.groupFilter")}>
            {["", ...groups].map((g) => (
              <button
                key={g || "all"}
                type="button"
                aria-pressed={group === g}
                onClick={() => set({ group: g })}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-md border px-3 text-[13px] font-medium transition-colors duration-150",
                  group === g ? "border-primary/60 bg-primary-soft text-primary-strong" : "border-line-strong bg-surface text-ink-soft hover:border-ink-faint hover:bg-subtle",
                )}
              >
                {g && <GroupIcon group={g} size="sm" />}
                {g ? dlGroup(g) : t("common.all")}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 lg:ml-auto">
            <span className="text-[13px] tabular-nums text-ink-muted" aria-live="polite">
              {t("products.shown", { n: fmtNumber(rows.length), total: fmtNumber(products.length) })}
            </span>
            {(group || search) && (
              <Button
                variant="tertiary"
                size="sm"
                onClick={() => {
                  setSearch("");
                  set({ q: null, group: null });
                }}
              >
                <FilterX className="h-4 w-4" aria-hidden /> {t("common.resetFilters")}
              </Button>
            )}
          </div>
        </div>
      </Card>
      <Card className="overflow-hidden">
        {error && !data ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(p) => p.sku_id}
            loading={isLoading}
            sort={sort}
            onSort={(s) => set({ sort: s.sort, order: s.order })}
            onRowClick={(p) => navigate(`/products/${encodeURIComponent(p.sku_id)}`)}
            rowLabel={(p) => t("products.open", { name: p.name })}
            empty={<EmptyState title={t("common.emptyFiltered")} />}
            skeletonRows={14}
          />
        )}
      </Card>
      {qvLast && (
        <ProductQuickView
          open={!!qv}
          onOpenChange={(o) => !o && setQv(null)}
          skuId={qvLast.sku_id}
          name={qvLast.name}
          group={qvLast.group}
          facts={[
            { label: t("common.price"), value: fmtMoney(qvLast.price_kzt) },
            { label: t("productQv.weightUnit"), value: qvLast.weight_kg ? fmtKg(qvLast.weight_kg) : null },
            { label: t("common.minPack"), value: fmtPcs(qvLast.min_pack), help: <HelpTip term="minPack" /> },
            { label: t("productQv.unitsMonth"), value: fmtQty(qvLast.units_month), kind: "historical" },
            { label: t("productQv.amountMonth"), value: fmtMoneyCompact(qvLast.amount_month), kind: "historical" },
            { label: t("productQv.outlets"), value: `${fmtNumber(qvLast.n_outlets)} · ${fmtPct(qvLast.coverage, 0)}`, kind: "historical" },
            { label: t("productQv.potOutlets"), value: fmtNumber(qvLast.potential_outlets), kind: "forecast" },
            { label: t("productQv.potAmount"), value: fmtMoneyCompact(qvLast.potential_amount), kind: "forecast" },
          ]}
        />
      )}
      <Footnote />
    </div>
  );
}
