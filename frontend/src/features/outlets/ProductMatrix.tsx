import { useMemo, useRef, useState } from "react";
import type { OutletProduct } from "@/types/api";
import { useT, type TKey } from "@/i18n";
import { STATUS_CELL, STATUS_ORDER } from "@/components/StatusBadge";
import { Tooltip } from "@/components/ui/tooltip";
import { GroupIcon } from "@/components/GroupIcon";
import { STATUS_ICON } from "@/components/StatusBadge";
import { fmtDate, fmtMoney, fmtNumber, fmtPcs, fmtQty } from "@/utils/format";
import { Badge } from "@/components/ui/badge";
import { RiskBadge } from "@/components/RiskBadge";
import { HelpTip } from "@/components/HelpTip";
import { ProductQuickView } from "@/features/products/ProductQuickView";
import { cn } from "@/utils/cn";
import { dlCategory, dlGroup } from "@/i18n/data";

/** 40-SKU matrix grouped by product group, colored by status. Click → quick product card (with a link to the forecast for this outlet). */
export function ProductMatrix({ products, outletId }: { products: OutletProduct[]; outletId: string }) {
  const t = useT();
  const [qv, setQv] = useState<OutletProduct | null>(null);
  const qvRef = useRef<OutletProduct | null>(null);
  if (qv) qvRef.current = qv;
  const q = qv ?? qvRef.current;
  const grouped = useMemo(() => {
    const m = new Map<string, OutletProduct[]>();
    products.forEach((p) => {
      const g = p.group || "—";
      if (!m.has(g)) m.set(g, []);
      m.get(g)!.push(p);
    });
    m.forEach((list) => list.sort((a, b) => a.sku_id.localeCompare(b.sku_id, "ru", { numeric: true })));
    return Array.from(m.entries());
  }, [products]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    products.forEach((p) => (c[p.status] = (c[p.status] ?? 0) + 1));
    return c;
  }, [products]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-x-4 gap-y-2 rounded-lg bg-subtle px-3 py-2.5" aria-label={t("outlet.legend")}>
        {STATUS_ORDER.filter((s) => counts[s]).map((s) => {
          const Icon = STATUS_ICON[s];
          return (
            <span key={s} className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-soft">
              <span className={cn("flex h-4 w-4 items-center justify-center rounded border", STATUS_CELL[s])} aria-hidden>
                {Icon && <Icon className="h-2.5 w-2.5" />}
              </span>
              {t(`status.${s}` as TKey)} <span className="tabular-nums text-ink-muted">{counts[s]}</span>
            </span>
          );
        })}
      </div>
      <div className="space-y-4">
        {grouped.map(([group, items]) => (
          <div key={group} className="grid grid-cols-1 gap-2 lg:grid-cols-[190px_1fr] lg:items-start">
            <div className="flex items-center gap-2 pt-1 text-[13px] font-medium text-ink">
              <GroupIcon group={group} size="sm" />
              <span className="truncate">{dlGroup(group)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
              {items.map((p) => (
                <Tooltip
                  key={p.sku_id}
                  content={
                    <div className="space-y-0.5">
                      <div className="font-semibold">{p.sku_name}</div>
                      <div>
                        {t(`status.${p.status}` as TKey)} · {p.kind === "forecast" ? t("kind.forecast") : t("kind.historical")}: {fmtQty(p.units)} {t("forecast.unitsAxis")},{" "}
                        {fmtMoney(p.amount_kzt)}
                      </div>
                      {p.category && (
                        <div>
                          {t("common.category")} {p.category}
                          {dlCategory(p.category_label) ? ` — ${dlCategory(p.category_label)}` : ""}
                        </div>
                      )}
                      {p.last_shipment && (
                        <div>
                          {t("common.lastShipment")}: {fmtDate(p.last_shipment)}
                        </div>
                      )}
                      {p.reason && <div className="opacity-80">{p.reason}</div>}
                    </div>
                  }
                >
                  <button
                    type="button"
                    onClick={() => setQv(p)}
                    aria-haspopup="dialog"
                    aria-label={`${p.sku_name}: ${t(`status.${p.status}` as TKey)}, ${fmtQty(p.units)} ${t("forecast.unitsAxis")}`}
                    className={cn(
                      "card-interactive group flex min-h-[60px] flex-col justify-between rounded-lg border px-2.5 py-2 text-left",
                      STATUS_CELL[p.status] ?? "border-line bg-surface",
                    )}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span className="line-clamp-2 text-[12px] font-medium leading-[15px] text-ink">{p.sku_name}</span>
                      {p.category && <span className="shrink-0 rounded bg-white/80 px-1 text-[10.5px] font-semibold leading-4 text-ink-soft">{p.category}</span>}
                    </div>
                    <div className="mt-1.5 text-[11.5px] tabular-nums">
                      <span className={cn("font-semibold", p.kind === "forecast" ? "text-forecast-strong" : "text-ink-soft")}>{fmtQty(p.units)}</span>
                      <span className="text-ink-muted"> {t("common.unitsShort")}{p.kind === "forecast" ? ` · ${t("kind.forecast")}` : ""}</span>
                    </div>
                  </button>
                </Tooltip>
              ))}
            </div>
          </div>
        ))}
      </div>
      {q && (
        <ProductQuickView
          open={!!qv}
          onOpenChange={(o) => !o && setQv(null)}
          skuId={q.sku_id}
          name={q.sku_name}
          group={q.group}
          category={q.category}
          categoryLabel={q.category_label}
          outletId={outletId}
          badges={
            <>
              <Badge tone="outline" className="h-6">
                {t("productQv.status")}: {t(`status.${q.status}` as TKey)}
              </Badge>
              {q.risk && <RiskBadge risk={q.risk} />}
            </>
          }
          facts={[
            { label: q.kind === "forecast" ? t("productQv.pairForecast") : t("productQv.pairActual"), value: fmtQty(q.units), kind: q.kind },
            { label: t("productQv.pairAmount"), value: fmtMoney(q.amount_kzt), kind: q.kind },
            { label: t("common.price"), value: fmtMoney(q.price_kzt) },
            { label: t("common.minPack"), value: fmtPcs(q.min_pack), help: <HelpTip term="minPack" /> },
            { label: t("common.lastShipment"), value: q.last_shipment ? fmtDate(q.last_shipment) : null, kind: "historical" },
            { label: t("common.nShipments"), value: q.n_shipments ? fmtNumber(q.n_shipments) : null, kind: "historical" },
          ]}
        />
      )}
    </div>
  );
}