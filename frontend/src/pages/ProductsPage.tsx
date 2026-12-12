import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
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
import { groupColor } from "@/components/charts/theme";
import { fmtKg, fmtMoney, fmtMoneyCompact, fmtNumber, fmtQty } from "@/utils/format";
import { arr, sortBy, uniq } from "@/utils/data";
import { cn } from "@/utils/cn";
import type { ProductRow } from "@/types/api";
import { CoverageBar, QualityChip } from "@/features/products/ProductBits";

export default function ProductsPage() {
  const t = useT();
  const navigate = useNavigate();
  const { get, set } = useUrlParams();
  const { data, isLoading, error, refetch } = useProducts();
  const [search, setSearch] = useState(get("q"));
  const group = get("group");
  const sort: SortState = { sort: get("sort", "amount_month"), order: get("order", "desc") === "asc" ? "asc" : "desc" };

  const products = arr<ProductRow>(data);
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
        <div className="min-w-[180px]">
          <div className="font-medium text-ink">{p.name}</div>
          <div className="flex items-center gap-1.5 text-[11.5px] text-ink-muted">
            <span className="h-2 w-2 rounded-sm" style={{ background: groupColor(p.group) }} />
            {p.sku_id} · {p.group}
          </div>
        </div>
      ),
    },
    { key: "price", header: t("products.colPrice"), sortKey: "price_kzt", align: "right", cell: (p) => fmtMoney(p.price_kzt) },
    { key: "weight", header: t("products.colWeight"), sortKey: "weight_kg", align: "right", hideBelow: "2xl", cell: (p) => fmtKg(p.weight_kg) },
    { key: "pack", header: t("products.colPack"), sortKey: "min_pack", align: "right", hideBelow: "xl", cell: (p) => `${fmtNumber(p.min_pack)} шт` },
    { key: "cov", header: t("products.colCoverage"), sortKey: "coverage", align: "right", cell: (p) => <CoverageBar value={p.coverage} /> },
    { key: "units", header: t("products.colUnits"), sortKey: "units_month", align: "right", hideBelow: "md", cell: (p) => fmtQty(p.units_month) },
    { key: "amount", header: t("outlets.colAmount"), sortKey: "amount_month", align: "right", cell: (p) => fmtMoneyCompact(p.amount_month) },
    { key: "potOut", header: t("products.colPotOutlets"), sortKey: "potential_outlets", align: "right", hideBelow: "2xl", cell: (p) => <span className="text-primary-strong">{fmtNumber(p.potential_outlets)}</span> },
    {
      key: "potAmt",
      header: t("products.colPotAmount"),
      sortKey: "potential_amount",
      align: "right",
      cell: (p) => <span className="font-medium text-primary-strong">{fmtMoneyCompact(p.potential_amount)}</span>,
    },
    { key: "q", header: t("products.colQuality"), sortKey: "val_logmae", align: "center", hideBelow: "md", cell: (p) => <QualityChip logmae={p.val_logmae} n={p.val_n} /> },
    { key: "trend", header: t("products.colTrend"), hideBelow: "xl", cell: (p) => <Sparkline data={arr<number>(p.trend)} /> },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("products.title")}
        subtitle={t("products.subtitle")}
        actions={
          <div className="flex items-center gap-1.5 text-[12px] text-ink-muted">
            <KindBadge kind="historical" /> {t("products.colUnits")}, {t("products.colCoverage").toLowerCase()}
            <KindBadge kind="forecast" className="ml-2" /> {t("products.colPotAmount").toLowerCase()}
          </div>
        }
      />
      <Card className="flex flex-wrap items-center gap-2 p-3">
        <Input
          className="w-full sm:w-[240px]"
          icon={<Search className="h-4 w-4" />}
          placeholder={t("products.searchPlaceholder")}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            set({ q: e.target.value });
          }}
        />
        <div className="flex flex-wrap gap-1.5">
          {["", ...groups].map((g) => (
            <button
              key={g || "all"}
              type="button"
              onClick={() => set({ group: g })}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors",
                group === g ? "border-primary/50 bg-primary-soft text-primary-strong" : "border-line-strong bg-surface text-ink-soft hover:bg-canvas",
              )}
            >
              {g && <span className="h-2 w-2 rounded-sm" style={{ background: groupColor(g) }} />}
              {g || t("common.all")}
            </button>
          ))}
        </div>
        <span className="ml-auto text-[12.5px] tabular-nums text-ink-muted">
          {fmtNumber(rows.length)} / {fmtNumber(products.length)}
        </span>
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
            empty={<EmptyState title={t("common.emptyFiltered")} />}
            skeletonRows={14}
          />
        )}
      </Card>
      <Footnote />
    </div>
  );
}
