import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { OutletProduct } from "@/types/api";
import { useT, type TKey } from "@/i18n";
import { STATUS_CELL, STATUS_ORDER } from "@/components/StatusBadge";
import { Tooltip } from "@/components/ui/tooltip";
import { groupColor } from "@/components/charts/theme";
import { fmtDate, fmtMoney, fmtQty } from "@/utils/format";
import { cn } from "@/utils/cn";

/** 40-SKU matrix grouped by product group, colored by status. Click → forecast lab. */
export function ProductMatrix({ products, outletId }: { products: OutletProduct[]; outletId: string }) {
  const t = useT();
  const navigate = useNavigate();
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
      <div className="mb-3 flex flex-wrap gap-x-3 gap-y-1.5">
        {STATUS_ORDER.filter((s) => counts[s]).map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5 text-[12px] text-ink-soft">
            <span className={cn("h-3 w-3 rounded-[3px] border", STATUS_CELL[s])} />
            {t(`status.${s}` as TKey)} <span className="tabular-nums text-ink-faint">{counts[s]}</span>
          </span>
        ))}
      </div>
      <div className="space-y-3">
        {grouped.map(([group, items], gi) => (
          <div key={group} className="grid gap-2 lg:grid-cols-[170px_1fr] lg:items-start">
            <div className="flex items-center gap-2 pt-1.5 text-[12.5px] font-medium text-ink">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: groupColor(group, gi) }} />
              <span className="truncate">{group}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-8">
              {items.map((p) => (
                <Tooltip
                  key={p.sku_id}
                  content={
                    <div className="space-y-0.5">
                      <div className="font-semibold">{p.sku_name}</div>
                      <div>
                        {t(`status.${p.status}` as TKey)} · {p.kind === "forecast" ? t("kind.forecast") : t("kind.historical")}: {fmtQty(p.units)} шт/мес,{" "}
                        {fmtMoney(p.amount_kzt)}
                      </div>
                      {p.category && (
                        <div>
                          {t("common.category")} {p.category}
                          {p.category_label ? ` — ${p.category_label}` : ""}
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
                    onClick={() => navigate(`/forecast?outlet_id=${encodeURIComponent(outletId)}&sku_id=${encodeURIComponent(p.sku_id)}`)}
                    className={cn(
                      "group flex min-h-[54px] flex-col justify-between rounded-md border px-2 py-1.5 text-left transition-all hover:-translate-y-px hover:shadow-card",
                      STATUS_CELL[p.status] ?? "border-line bg-surface",
                    )}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span className="line-clamp-2 text-[11.5px] font-medium leading-[14px] text-ink">{p.sku_name}</span>
                      {p.category && <span className="shrink-0 rounded bg-white/70 px-1 text-[10px] font-semibold leading-4">{p.category}</span>}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px]">
                      <span className="tabular-nums">
                        {fmtQty(p.units)}
                        <span className="opacity-60"> шт{p.kind === "forecast" ? " · прогн." : ""}</span>
                      </span>
                    </div>
                  </button>
                </Tooltip>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
