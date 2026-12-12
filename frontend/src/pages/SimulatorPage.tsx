import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import type { EChartsOption } from "echarts";
import { AlertTriangle, Bookmark, Check, Loader2, Package, Scale, ShieldAlert, Sparkles, Trash2, Wallet, X } from "lucide-react";
import { useOutlet, useSimulate } from "@/hooks/queries";
import { useUrlParams } from "@/hooks/useUrlParams";
import { useT, type TKey } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { KpiCard } from "@/components/KpiCard";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { KindBadge } from "@/components/KindBadge";
import { RiskBadge } from "@/components/RiskBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState, ErrorState } from "@/components/States";
import { Skeleton } from "@/components/ui/skeleton";
import { Footnote } from "@/components/Footnote";
import { EChart } from "@/components/charts/EChart";
import { axisCommon, baseTooltip, chartColors, groupColor, legendCommon } from "@/components/charts/theme";
import { OutletCombobox } from "@/features/outlets/OutletCombobox";
import { PacksMeter } from "@/features/recommendations/RecommendationList";
import { fmtCompact, fmtKg, fmtMoney, fmtMoneyCompact, fmtNumber, fmtPct, fmtProb, fmtQty } from "@/utils/format";
import { arr } from "@/utils/data";
import { cn } from "@/utils/cn";
import type { OutletProduct, SimulateItem, SimulateResponse } from "@/types/api";

const ELIGIBLE = new Set(["recommended", "opportunity", "not_recommended"]);
const MAX = 15;

interface SavedScenario {
  id: number;
  outletId: string;
  skuIds: string[];
  result: SimulateResponse;
}

function ComparisonChart({ result }: { result: SimulateResponse }) {
  const t = useT();
  const b = result.baseline;
  const tot = result.totals;
  const option = useMemo<EChartsOption>(() => {
    const cats = [t("common.amount"), t("common.units")];
    // Normalise both metrics to baseline = 100% so they share one axis; tooltip shows absolute values.
    const baseVals = [b.amount_month, b.units_month];
    const addVals = [tot.amount_kzt, tot.units];
    const pct = (v: number, base: number) => (base > 0 ? (v / base) * 100 : 0);
    return {
      grid: { left: 4, right: 56, top: 34, bottom: 4, containLabel: true },
      legend: { ...legendCommon, top: 0, left: 0 },
      tooltip: {
        ...baseTooltip,
        axisPointer: { type: "shadow", shadowStyle: { color: "rgba(11,27,51,0.04)" } },
        formatter: (ps: unknown) => {
          const arrP = ps as { dataIndex: number; marker: string; seriesName: string; seriesIndex: number }[];
          const i = arrP[0]?.dataIndex ?? 0;
          const fmt = i === 0 ? fmtMoney : (v: number) => `${fmtQty(v)} шт`;
          return (
            `<b>${cats[i]}</b><br/>` +
            arrP.map((p) => `${p.marker}${p.seriesName}: <b>${fmt(p.seriesIndex === 0 ? baseVals[i] : addVals[i])}</b>`).join("<br/>")
          );
        },
      },
      xAxis: {
        type: "value",
        ...axisCommon,
        axisLine: { show: false },
        axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => `${fmtNumber(v)}%` },
      },
      yAxis: { type: "category", data: cats, inverse: true, ...axisCommon, splitLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, color: chartColors.ink } },
      series: [
        {
          name: `${t("sim.baseline")} (${t("kind.historical")})`,
          type: "bar",
          stack: "s",
          data: baseVals.map((v) => (v > 0 ? 100 : 0)),
          barMaxWidth: 26,
          itemStyle: { color: chartColors.historical },
        },
        {
          name: `${t("sim.added")} (${t("kind.scenario")})`,
          type: "bar",
          stack: "s",
          data: addVals.map((v, i) => pct(v, baseVals[i])),
          barMaxWidth: 26,
          itemStyle: { color: chartColors.scenario, borderRadius: [0, 4, 4, 0] },
          label: {
            show: true,
            position: "right",
            color: chartColors.scenario,
            fontSize: 11,
            fontWeight: 600,
            formatter: (p: unknown) => `+${fmtNumber((p as { value: number }).value, 1)}%`,
          },
        },
      ],
    };
  }, [b, tot, t]);
  return <EChart option={option} height={150} />;
}

export default function SimulatorPage() {
  const t = useT();
  const { get, set } = useUrlParams();
  const outletId = get("outlet_id");
  const urlSkus = get("sku_ids");
  const outlet = useOutlet(outletId || undefined);
  const sim = useSimulate();
  const [selected, setSelected] = useState<string[]>(() => (urlSkus ? urlSkus.split(",").filter(Boolean).slice(0, MAX) : []));
  const [saved, setSaved] = useState<SavedScenario[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const seq = useRef(0);

  // Reset selection when the outlet changes (except for the initial deep link).
  const prevOutlet = useRef(outletId);
  useEffect(() => {
    if (prevOutlet.current !== outletId) {
      setSelected([]);
      sim.reset();
      prevOutlet.current = outletId;
    }
  }, [outletId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    set({ sku_ids: selected.join(",") || null });
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const products = arr<OutletProduct>(outlet.data?.products);
  const grouped = useMemo(() => {
    const m = new Map<string, OutletProduct[]>();
    [...products]
      .sort((a, b) => Number(ELIGIBLE.has(b.status)) - Number(ELIGIBLE.has(a.status)) || (b.amount_kzt ?? 0) - (a.amount_kzt ?? 0))
      .forEach((p) => {
        if (!m.has(p.group)) m.set(p.group, []);
        m.get(p.group)!.push(p);
      });
    return Array.from(m.entries());
  }, [products]);

  // Debounced auto-run whenever the selection changes.
  useEffect(() => {
    if (!outletId || !selected.length || !outlet.data) return;
    const id = setTimeout(() => sim.mutate({ outlet_id: outletId, sku_ids: selected }), 350);
    return () => clearTimeout(id);
  }, [outletId, selected, outlet.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (p: OutletProduct) => {
    if (!ELIGIBLE.has(p.status)) return;
    setSelected((s) => {
      if (s.includes(p.sku_id)) return s.filter((x) => x !== p.sku_id);
      if (s.length >= MAX) return s;
      return [...s, p.sku_id];
    });
  };

  const selectRecommended = () => {
    // Recommended first, then the strongest opportunities (by forecast amount) — up to 5 items.
    const rank = (p: OutletProduct) => (p.status === "recommended" ? 0 : p.status === "opportunity" ? 1 : 2);
    const best = products
      .filter((p) => p.status === "recommended" || p.status === "opportunity")
      .sort((a, b) => rank(a) - rank(b) || (b.amount_kzt ?? 0) - (a.amount_kzt ?? 0))
      .slice(0, 5)
      .map((p) => p.sku_id);
    setSelected(best);
  };

  const result = sim.data && selected.length ? sim.data : null;
  const items = arr<SimulateItem>(result?.items);
  const riskCounts = useMemo(() => {
    const c = { low: 0, medium: 0, high: 0 };
    items.forEach((i) => {
      if (i.risk in c) c[i.risk as keyof typeof c] += 1;
    });
    return c;
  }, [items]);

  const saveScenario = () => {
    if (!result || !outletId) return;
    if (saved.length >= 3) {
      setNotice(t("sim.limitReached"));
      return;
    }
    seq.current += 1;
    setSaved((s) => [...s, { id: seq.current, outletId, skuIds: [...selected], result }]);
    setNotice(null);
  };

  const disclaimer = result?.disclaimer || t("sim.disclaimerFallback");

  return (
    <div className="space-y-4">
      <PageHeader title={t("sim.title")} subtitle={t("sim.subtitle")} badges={<KindBadge kind="scenario" />} />

      <div className="flex gap-3 rounded-xl border border-scenario/25 bg-scenario-soft/60 px-4 py-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-scenario" />
        <div className="text-[13px] text-ink">
          <span className="font-semibold">{t("sim.disclaimerTitle")}: </span>
          {disclaimer}{" "}
          {!/каннибал/i.test(disclaimer) && <span className="text-ink-soft">{t("sim.noCausal")}</span>}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[400px_minmax(0,1fr)]">
        {/* Builder */}
        <Card className="self-start">
          <CardHeader title={t("sim.pickOutlet")} />
          <CardBody>
            <OutletCombobox value={outletId} placeholder={t("common.selectOutlet")} onSelect={(o) => set({ outlet_id: o.outlet_id, sku_ids: null })} />
            {outlet.data?.outlet && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted">
                <Link className="link" to={`/outlets/${encodeURIComponent(outlet.data.outlet.outlet_id)}`}>
                  {outlet.data.outlet.outlet_id}
                </Link>
                · {outlet.data.outlet.type} · {outlet.data.outlet.locality}
                {outlet.data.outlet.is_key_account && <Badge tone="secondary">KA</Badge>}
                <span className="ml-auto tabular-nums">
                  {fmtMoneyCompact(outlet.data.outlet.amount_month)} {t("common.perMonthShort")}
                </span>
              </div>
            )}
          </CardBody>
          <div className="border-t border-line" />
          <CardHeader
            title={t("sim.pickProducts")}
            subtitle={t("sim.pickHint")}
            actions={
              outletId && products.length ? (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={selectRecommended}>
                    <Sparkles className="h-3.5 w-3.5" /> {t("sim.selectRecommended")}
                  </Button>
                  {selected.length > 0 && (
                    <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ) : undefined
            }
          />
          <CardBody>
            {!outletId ? (
              <EmptyState title={t("sim.noOutlet")} compact />
            ) : outlet.isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-9" />
                ))}
              </div>
            ) : outlet.error ? (
              <ErrorState error={outlet.error} onRetry={() => outlet.refetch()} compact />
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between text-[12px]">
                  <span className={cn("font-medium tabular-nums", selected.length >= MAX ? "text-risk-medium" : "text-ink-soft")}>
                    {t("sim.selected", { n: selected.length })}
                  </span>
                  <KindBadge kind="forecast" />
                </div>
                <div className="max-h-[560px] space-y-3 overflow-y-auto pr-1">
                  {grouped.map(([g, list], gi) => (
                    <div key={g}>
                      <div className="mb-1 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-ink-muted">
                        <span className="h-2 w-2 rounded-sm" style={{ background: groupColor(g, gi) }} />
                        {g}
                      </div>
                      <div className="space-y-1">
                        {list.map((p) => {
                          const eligible = ELIGIBLE.has(p.status);
                          const on = selected.includes(p.sku_id);
                          const disabled = !eligible || (!on && selected.length >= MAX);
                          return (
                            <button
                              key={p.sku_id}
                              type="button"
                              onClick={() => toggle(p)}
                              disabled={disabled}
                              aria-pressed={on}
                              className={cn(
                                "flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left transition-colors",
                                on ? "border-scenario/40 bg-scenario-soft" : "border-line hover:bg-canvas",
                                disabled && "cursor-not-allowed opacity-55 hover:bg-transparent",
                              )}
                            >
                              <span
                                className={cn(
                                  "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                                  on ? "border-scenario bg-scenario text-white" : "border-line-strong bg-surface",
                                )}
                              >
                                {on && <Check className="h-3 w-3" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[12.5px] font-medium text-ink">{p.sku_name}</span>
                                <span className="block text-[11px] text-ink-muted">
                                  {eligible
                                    ? `${fmtQty(p.units)} шт · ${fmtMoneyCompact(p.amount_kzt)} · ${t("common.category")} ${p.category || "—"}`
                                    : `${t("sim.ineligible")}: ${t(`status.${p.status}` as TKey)}`}
                                </span>
                              </span>
                              {eligible ? <RiskBadge risk={p.risk} /> : <StatusBadge status={p.status} />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardBody>
        </Card>

        {/* Result */}
        <div className="space-y-4">
          {!result && !sim.isPending ? (
            <Card>
              <EmptyState title={outletId ? t("sim.pickHint") : t("sim.noOutlet")} />
            </Card>
          ) : sim.error ? (
            <Card>
              <ErrorState error={sim.error} onRetry={() => outletId && sim.mutate({ outlet_id: outletId, sku_ids: selected })} />
            </Card>
          ) : !result ? (
            <div className="grid gap-3">
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-48 rounded-xl" />
            </div>
          ) : (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: sim.isPending ? 0.6 : 1 }} className="space-y-4">
              <div className="grid grid-cols-2 gap-3 2xl:grid-cols-3">
                <KpiCard accent="scenario" kind="scenario" icon={<Wallet className="h-4 w-4" />} label={t("sim.totalAmount")} value={result.totals.amount_kzt} format={fmtMoneyCompact} sub={`+${fmtPct(result.baseline.amount_month > 0 ? result.totals.amount_kzt / result.baseline.amount_month : null, 0)} ${t("sim.vsBaseline")}`} />
                <KpiCard accent="scenario" kind="scenario" icon={<Package className="h-4 w-4" />} label={t("sim.totalUnits")} value={result.totals.units} format={(n) => `${fmtQty(n)} шт`} sub={fmtKg(result.totals.kg)} />
                <KpiCard accent="scenario" kind="scenario" icon={<Sparkles className="h-4 w-4" />} label={t("sim.expectedValue")} value={result.totals.expected_value_kzt} format={fmtMoneyCompact} />
                <KpiCard icon={<Scale className="h-4 w-4" />} label={t("sim.minPackCost")} value={result.totals.min_pack_cost_kzt} format={fmtMoneyCompact} sub={t("sim.minPackCostHint")} />
                <KpiCard accent="risk" icon={<ShieldAlert className="h-4 w-4" />} label={t("sim.highRisk")} value={result.totals.high_risk} format={(n) => fmtNumber(n)} />
                <Card className="px-4 py-3.5">
                  <div className="text-[12.5px] font-medium text-ink-muted">{t("sim.riskCounts")}</div>
                  <div className="mt-2.5 flex gap-1.5">
                    <Badge tone="low">{t("risk.low")} {riskCounts.low}</Badge>
                    <Badge tone="medium">{t("risk.medium")} {riskCounts.medium}</Badge>
                    <Badge tone="high">{t("risk.high")} {riskCounts.high}</Badge>
                  </div>
                  <div className="mt-2 text-[12px] text-ink-muted">
                    {t("sim.baseline")}: {fmtNumber(result.baseline.n_skus)} SKU → {fmtNumber(result.baseline.n_skus + items.filter((i) => i.eligible).length)} SKU
                  </div>
                </Card>
              </div>

              <Card>
                <CardHeader
                  title={`${t("sim.baseline")} vs ${t("sim.scenario")}`}
                  subtitle={`${t("sim.baseline")}: ${fmtMoney(result.baseline.amount_month)} · ${fmtCompact(result.baseline.units_month)} шт${t("common.perMonthShort")}`}
                  actions={
                    <>
                      <KindBadge kind="historical" />
                      <KindBadge kind="scenario" />
                      <Button size="sm" variant="primary" onClick={saveScenario} disabled={saved.length >= 3}>
                        <Bookmark className="h-3.5 w-3.5" /> {t("sim.save")}
                      </Button>
                    </>
                  }
                />
                <CardBody>
                  <ComparisonChart result={result} />
                  {notice && <div className="mt-2 text-[12px] text-risk-medium">{notice}</div>}
                </CardBody>
              </Card>

              <Card className="overflow-hidden">
                <CardHeader title={t("sim.items")} actions={<KindBadge kind="scenario" />} className="pb-3" />
                <Table>
                  <THead>
                    <tr>
                      <TH>{t("common.product")}</TH>
                      <TH className="text-right">{t("common.unitsShort")}{t("common.perMonthShort")}</TH>
                      <TH className="text-right">₸{t("common.perMonthShort")}</TH>
                      <TH className="hidden text-right lg:table-cell">{t("common.kg")}</TH>
                      <TH className="text-right">{t("common.minPack")}</TH>
                      <TH>{t("recs.packs2m")}</TH>
                      <TH className="text-right">P(≥1)</TH>
                      <TH>{t("common.risk")}</TH>
                      <TH className="hidden xl:table-cell">{t("sim.note")}</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {items.map((i) => (
                      <TR key={i.sku_id} className={cn(!i.eligible && "bg-risk-high-soft/40")}>
                        <TD>
                          <div className="font-medium text-ink">{i.sku_name}</div>
                          <div className="flex items-center gap-1 text-[11.5px] text-ink-muted">
                            {i.group}
                            {!i.eligible && <Badge tone="high">{t("sim.ineligible")}</Badge>}
                          </div>
                        </TD>
                        <TD className="text-right tabular-nums">{fmtQty(i.units)}</TD>
                        <TD className="text-right font-medium tabular-nums text-scenario">{fmtMoneyCompact(i.amount_kzt)}</TD>
                        <TD className="hidden text-right tabular-nums lg:table-cell">{fmtKg(i.kg)}</TD>
                        <TD className="text-right tabular-nums">
                          {fmtNumber(i.min_pack)}
                          {i.min_pack_cost_kzt != null && <div className="text-[11px] text-ink-muted">{fmtMoneyCompact(i.min_pack_cost_kzt)}</div>}
                        </TD>
                        <TD>
                          <PacksMeter packs={i.packs_2m} />
                        </TD>
                        <TD className="text-right tabular-nums">{i.p_pack == null ? "—" : fmtProb(i.p_pack)}</TD>
                        <TD>
                          <RiskBadge risk={i.risk} />
                        </TD>
                        <TD className="hidden max-w-[260px] text-[12px] text-ink-soft xl:table-cell">
                          <Tooltip content={i.note && i.note.length > 60 ? i.note : undefined}>
                            <span className="line-clamp-2">{i.note || "—"}</span>
                          </Tooltip>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </Card>
            </motion.div>
          )}
          {sim.isPending && (
            <div className="flex items-center gap-2 text-[12px] text-ink-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t("sim.running")}
            </div>
          )}
        </div>
      </div>

      {saved.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader title={t("sim.compare")} subtitle={t("sim.savedHint")} actions={<KindBadge kind="scenario" />} className="pb-3" />
          <div className="grid gap-3 px-5 pb-5 md:grid-cols-3">
            <AnimatePresence>
              {saved.map((s, idx) => (
                <motion.div
                  key={s.id}
                  layout
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  className="rounded-lg border border-scenario/25 bg-surface p-4"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-scenario">
                        {t("sim.scenario")} {idx + 1}
                      </div>
                      <Link to={`/outlets/${encodeURIComponent(s.outletId)}`} className="link text-[13px]">
                        {s.outletId}
                      </Link>
                      <span className="text-[12px] text-ink-muted"> · {s.skuIds.length} SKU</span>
                    </div>
                    <Button size="icon" variant="ghost" aria-label={t("sim.remove")} onClick={() => setSaved((xs) => xs.filter((x) => x.id !== s.id))}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-[12.5px]">
                    <dt className="text-ink-muted">{t("sim.totalAmount")}</dt>
                    <dd className="text-right font-semibold tabular-nums text-scenario">{fmtMoneyCompact(s.result.totals.amount_kzt)}</dd>
                    <dt className="text-ink-muted">{t("sim.totalUnits")}</dt>
                    <dd className="text-right tabular-nums">{fmtQty(s.result.totals.units)} шт</dd>
                    <dt className="text-ink-muted">{t("sim.expectedValue")}</dt>
                    <dd className="text-right tabular-nums">{fmtMoneyCompact(s.result.totals.expected_value_kzt)}</dd>
                    <dt className="text-ink-muted">{t("sim.minPackCost")}</dt>
                    <dd className="text-right tabular-nums">{fmtMoneyCompact(s.result.totals.min_pack_cost_kzt)}</dd>
                    <dt className="text-ink-muted">{t("sim.highRisk")}</dt>
                    <dd className="text-right tabular-nums">{fmtNumber(s.result.totals.high_risk)}</dd>
                    <dt className="text-ink-muted">{t("sim.baseline")}</dt>
                    <dd className="text-right tabular-nums text-ink-soft">{fmtMoneyCompact(s.result.baseline.amount_month)}</dd>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {arr<SimulateItem>(s.result.items).map((i) => (
                      <Badge key={i.sku_id} tone={i.risk === "high" ? "high" : "outline"} title={i.sku_name}>
                        {i.sku_id}
                      </Badge>
                    ))}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </Card>
      )}
      <Footnote />
    </div>
  );
}
