import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import type { EChartsOption } from "echarts";
import { ArrowRight, Bookmark, Check, CheckCircle2, Loader2, Package, Scale, ShieldAlert, Sparkles, Store, Trash2, Wallet, X } from "lucide-react";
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
import { Callout } from "@/components/Callout";
import { GroupIcon } from "@/components/GroupIcon";
import { EChart } from "@/components/charts/EChart";
import { axisCommon, baseTooltip, chartColors, legendCommon } from "@/components/charts/theme";
import { OutletCombobox } from "@/features/outlets/OutletCombobox";
import { PacksMeter } from "@/features/recommendations/RecommendationList";
import { fmtKg, fmtMoney, fmtMoneyCompact, fmtNumber, fmtPct, fmtProb, fmtQty, fmtPcs, fmtUnits, units } from "@/utils/format";
import { useToast } from "@/components/ui/toast";
import { arr } from "@/utils/data";
import { cn } from "@/utils/cn";
import type { OutletProduct, SimulateItem, SimulateRequest, SimulateResponse } from "@/types/api";
import { dlGroup, dlLocality, dlType } from "@/i18n/data";
import { ApiTextNote, HelpTip } from "@/components/HelpTip";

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
          const fmt = i === 0 ? fmtMoney : (v: number) => fmtPcs(v);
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
          itemStyle: { color: chartColors.history },
        },
        {
          name: `${t("sim.added")} (${t("kind.scenario")})`,
          type: "bar",
          stack: "s",
          data: addVals.map((v, i) => pct(v, baseVals[i])),
          barMaxWidth: 26,
          itemStyle: { color: chartColors.scenario, borderRadius: [0, 4, 4, 0] },
          emphasis: { disabled: true },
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

function Best({ on }: { on: boolean }) {
  const t = useT();
  if (!on) return null;
  return (
    <span className="mr-1 inline-flex h-[18px] items-center rounded-full bg-success-soft px-1.5 align-middle text-[10.5px] font-semibold text-success-strong">
      {t("sim.best")}
    </span>
  );
}

function HowItWorks() {
  const t = useT();
  const steps = [t("sim.step1"), t("sim.step2"), t("sim.step3")];
  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-scenario-soft text-scenario" aria-hidden>
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="text-[16px] font-semibold text-ink">{t("sim.howTitle")}</div>
      </div>
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[12.5px] font-semibold text-primary-strong" aria-hidden>
              {i + 1}
            </span>
            <span className="text-[14px] leading-6 text-ink-soft">{s}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** Before → after, built only from API values (baseline + scenario totals). */
function BeforeAfter({ result }: { result: SimulateResponse }) {
  const t = useT();
  const b = result.baseline;
  const tot = result.totals;
  const addedSkus = arr<SimulateItem>(result.items).filter((i) => i.eligible).length;
  /**
   * Compact formats hide small changes ("11 тыс шт → 11 тыс шт, +174 шт"). If before and after look the same
   * in compact form, both are shown at full precision from the exact API numbers (no reconstruction from labels).
   */
  const pair = (before: number, after: number, compact: (n: number) => string, full: (n: number) => string) =>
    compact(before) === compact(after) ? [full(before), full(after)] : [compact(before), compact(after)];
  const rel = (d: number, base: number) => (base > 0 && d > 0 ? ` (${fmtPct(d / base, d / base < 0.01 ? 2 : 1)})` : "");
  const fullKg = (n: number) => `${fmtQty(n)}\u202F${units().kg}`;
  const [aB, aA] = pair(b.amount_month, b.amount_month + tot.amount_kzt, fmtMoneyCompact, fmtMoney);
  const [uB, uA] = pair(b.units_month, b.units_month + tot.units, (n) => fmtUnits(n, true), (n) => fmtUnits(n));
  const [kB, kA] = pair(b.kg_month, b.kg_month + tot.kg, fmtKg, fullKg);
  const rows = [
    { label: t("common.amount"), before: aB, after: aA, delta: `+${tot.amount_kzt >= 1e4 ? fmtMoneyCompact(tot.amount_kzt) : fmtMoney(tot.amount_kzt)}${rel(tot.amount_kzt, b.amount_month)}` },
    { label: t("common.units"), before: uB, after: uA, delta: `+${fmtUnits(tot.units)}${rel(tot.units, b.units_month)}` },
    { label: t("common.kg"), before: kB, after: kA, delta: `+${fmtKg(tot.kg)}${rel(tot.kg, b.kg_month)}` },
    { label: "SKU", before: fmtNumber(b.n_skus), after: fmtNumber(b.n_skus + addedSkus), delta: `+${fmtNumber(addedSkus)}` },
  ];
  return (
    <div className="overflow-hidden rounded-lg border border-line" data-before-after>
      <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 border-b border-line bg-subtle px-3 py-2.5 sm:px-4 text-[12px] font-medium text-ink-muted sm:gap-x-8">
        <span />
        <span className="flex flex-col items-end gap-1 text-right sm:flex-row sm:items-center sm:gap-1.5">
          {t("sim.before")} <KindBadge kind="historical" withHint={false} />
        </span>
        <span aria-hidden />
        <span className="flex flex-col items-end gap-1 text-right sm:flex-row sm:items-center sm:gap-1.5">
          {t("sim.after")} <KindBadge kind="scenario" withHint={false} />
        </span>
      </div>
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 border-b border-line px-3 py-3 sm:px-4 last:border-0 sm:gap-x-8">
          <span className="text-[13px] text-ink-muted">{r.label}</span>
          <span className="text-right text-[14px] font-medium tabular-nums text-ink-soft">{r.before}</span>
          <ArrowRight className="h-4 w-4 text-ink-faint" aria-hidden />
          <span className="text-right">
            {/* key = value: the highlight replays only when the API returns a new number */}
            <span key={r.after} className="-mx-1 block animate-value-flash rounded px-1 text-[14px] font-bold tabular-nums text-ink">
              {r.after}
            </span>
            <span className="block text-[12px] font-medium tabular-nums text-scenario">{r.delta}</span>
          </span>
        </div>
      ))}
    </div>
  );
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
  const seq = useRef(0);

  // Reset selection when the outlet changes (except for the initial deep link).
  const prevOutlet = useRef(outletId);
  useEffect(() => {
    if (prevOutlet.current !== outletId) {
      setSelected([]);
      sim.reset();
      lastShown.current = null;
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

  /**
   * A result is "fresh" only if the API answered for exactly the current outlet + product set.
   * During the 350 ms debounce or while a request is in flight the previous result is shown dimmed
   * with a "recalculating" notice and cannot be saved. TanStack's mutation observer follows only the
   * latest mutate() call, so an older response can never overwrite a newer one.
   */
  const sameParams = (v: SimulateRequest | undefined) =>
    !!v && v.outlet_id === outletId && v.sku_ids.length === selected.length && v.sku_ids.every((s) => selected.includes(s));
  const isCurrent = selected.length > 0 && sameParams(sim.variables);
  const fresh = isCurrent && sim.data ? sim.data : null;
  const lastShown = useRef<SimulateResponse | null>(null);
  if (fresh) lastShown.current = fresh;
  const currentError = isCurrent && sim.isError ? sim.error : null;
  const recalculating = selected.length > 0 && !fresh && !currentError;
  const result = fresh ?? (recalculating && lastShown.current?.outlet?.outlet_id === outletId ? lastShown.current : null);
  const items = arr<SimulateItem>(result?.items);
  const riskCounts = useMemo(() => {
    const c = { low: 0, medium: 0, high: 0 };
    items.forEach((i) => {
      if (i.risk in c) c[i.risk as keyof typeof c] += 1;
    });
    return c;
  }, [items]);

  const toast = useToast();
  const saveScenario = () => {
    if (!fresh || !outletId) return;
    const skuIds = [...(sim.variables?.sku_ids ?? selected)];
    const sig = `${outletId}|${[...skuIds].sort().join(",")}`;
    if (saved.some((x) => `${x.outletId}|${[...x.skuIds].sort().join(",")}` === sig)) {
      toast.show({ tone: "info", key: "sim-save", title: t("toast.scenarioDuplicate") });
      return;
    }
    if (saved.length >= 3) {
      toast.show({ tone: "warning", key: "sim-save", title: t("sim.limitReached"), description: t("toast.scenarioLimitHint") });
      return;
    }
    seq.current += 1;
    setSaved((s) => [...s, { id: seq.current, outletId, skuIds, result: fresh }]);
    toast.show({
      tone: "success",
      key: "sim-save",
      title: t("toast.scenarioSaved", { n: saved.length + 1 }),
      description: `${outletId} · ${skuIds.length} SKU · +${fmtMoneyCompact(fresh.totals.amount_kzt)}${t("common.perMonthShort")}`,
    });
  };
  type TotKey = keyof SimulateResponse["totals"];
  /** Marks the best saved scenario per metric (only when ≥2 are saved and values differ). */
  const best = (sc: SavedScenario, k: TotKey, dir: "max" | "min") => {
    if (saved.length < 2) return false;
    const vals = saved.map((x) => x.result.totals[k]);
    const target = dir === "max" ? Math.max(...vals) : Math.min(...vals);
    return vals.some((v) => v !== target) && sc.result.totals[k] === target;
  };
  const removeScenario = (id: number, label: string) => {
    setSaved((xs) => xs.filter((x) => x.id !== id));
    toast.show({ tone: "info", key: `sim-remove-${id}`, title: t("toast.scenarioRemoved", { name: label }) });
  };


  const disclaimer = result?.disclaimer || t("sim.disclaimerFallback");

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader title={t("sim.title")} subtitle={t("sim.subtitle")} badges={<KindBadge kind="scenario" />} />

      <Callout tone="scenario" title={<span className="inline-flex flex-wrap items-center gap-2">{t("sim.disclaimerTitle")} <ApiTextNote /></span>}>
        {disclaimer} {!/каннибал/i.test(disclaimer) && <span>{t("sim.noCausal")}</span>}
      </Callout>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[420px_minmax(0,1fr)]">
        {/* Inputs */}
        <Card className="self-start">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <div className="eyebrow">{t("sim.inputsTitle")}</div>
          </div>
          <CardHeader title={t("sim.pickOutlet")} icon={<Store className="h-4 w-4" />} />
          <CardBody>
            <OutletCombobox value={outletId} placeholder={t("common.selectOutlet")} ariaLabel={t("sim.pickOutlet")} onSelect={(o) => o.outlet_id !== outletId && set({ outlet_id: o.outlet_id, sku_ids: null })} />
            {outlet.data?.outlet && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-lg bg-subtle px-3 py-2 text-[12.5px] text-ink-muted">
                <Link className="link" to={`/outlets/${encodeURIComponent(outlet.data.outlet.outlet_id)}`}>
                  {outlet.data.outlet.outlet_id}
                </Link>
                · {dlType(outlet.data.outlet.type)} · {dlLocality(outlet.data.outlet.locality)}
                {outlet.data.outlet.is_key_account && <Badge tone="slate">KA</Badge>}
                <span className="ml-auto tabular-nums text-ink-soft">
                  {fmtMoneyCompact(outlet.data.outlet.amount_month)} {t("common.perMonthShort")}
                </span>
              </div>
            )}
          </CardBody>
          <div className="border-t border-line" />
          <CardHeader
            icon={<Package className="h-4 w-4" />}
            title={t("sim.pickProducts")}
            subtitle={t("sim.pickHint")}
            actions={
              outletId && products.length ? (
                <div className="flex gap-1">
                  <Button size="sm" variant="secondary" onClick={selectRecommended}>
                    <Sparkles className="h-3.5 w-3.5" aria-hidden /> {t("sim.selectRecommended")}
                  </Button>
                  {selected.length > 0 && (
                    <Button size="icon-sm" variant="tertiary" onClick={() => setSelected([])} aria-label={t("sim.clearSelection")}>
                      <X className="h-4 w-4" />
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
                <div className="mb-3 flex items-center justify-between text-[12.5px]">
                  <span className={cn("font-medium tabular-nums", selected.length >= MAX ? "text-warning-strong" : "text-ink-soft")} aria-live="polite">
                    {t("sim.selected", { n: selected.length })}
                  </span>
                  <KindBadge kind="forecast" />
                </div>
                <div className="max-h-[600px] space-y-4 overflow-y-auto pr-1">
                  {grouped.map(([g, list]) => (
                    <div key={g}>
                      <div className="mb-1.5 flex items-center gap-2 text-[12.5px] font-semibold text-ink-soft">
                        <GroupIcon group={g} size="sm" />
                        {dlGroup(g)}
                      </div>
                      <div className="space-y-1.5">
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
                                "flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors duration-150",
                                on ? "border-primary/60 bg-primary-subtle" : "border-line hover:border-line-strong hover:bg-subtle",
                                disabled && "cursor-not-allowed opacity-50 hover:border-line hover:bg-transparent",
                              )}
                            >
                              <span
                                className={cn(
                                  "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border",
                                  on ? "border-primary-hover bg-primary text-primary-fg" : "border-line-strong bg-surface",
                                )}
                                aria-hidden
                              >
                                {on && <Check className="h-3 w-3" strokeWidth={3} />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[13px] font-medium text-ink" title={p.sku_name}>{p.sku_name}</span>
                                <span className="block text-[12px] text-ink-muted">
                                  {eligible
                                    ? `${fmtPcs(p.units)} · ${fmtMoneyCompact(p.amount_kzt)} · ${t("common.category")} ${p.category || "—"}`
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
          {recalculating && result && (
            <div role="status" className="flex items-center gap-2 rounded-lg border border-line bg-subtle px-3 py-2 text-[12.5px] text-ink-soft">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-scenario" aria-hidden /> {t("sim.recalculating")}
            </div>
          )}
          {!outletId || !selected.length ? (
            <HowItWorks />
          ) : currentError ? (
            <Card>
              <ErrorState error={currentError} onRetry={() => outletId && sim.mutate({ outlet_id: outletId, sku_ids: selected })} />
            </Card>
          ) : !result ? (
            <div className="grid gap-3">
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-48 rounded-xl" />
            </div>
          ) : (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: fresh ? 1 : 0.5 }} transition={{ duration: 0.15 }} className="space-y-4" aria-busy={!fresh || undefined}>
              <Card>
                <CardHeader
                  title={t("sim.resultsTitle")}
                  subtitle={`${t("sim.baseline")}: ${fmtMoney(result.baseline.amount_month)} · ${fmtUnits(result.baseline.units_month)}${t("common.perMonthShort")}`}
                  icon={<CheckCircle2 className="h-4 w-4" />}
                  actions={
                    <Button size="sm" variant="primary" onClick={saveScenario} disabled={!fresh}>
                      <Bookmark className="h-3.5 w-3.5" aria-hidden /> {t("sim.save")}
                    </Button>
                  }
                />
                <CardBody className="grid grid-cols-1 gap-5 2xl:grid-cols-[1.1fr_1fr]">
                  <BeforeAfter result={result} />
                  <div>
                    <ComparisonChart result={result} />
                  </div>
                </CardBody>
              </Card>

              <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                <KpiCard tone="scenario" kind="scenario" icon={<Wallet className="h-4 w-4" />} label={t("sim.totalAmount")} value={result.totals.amount_kzt} format={fmtMoneyCompact} sub={`+${fmtPct(result.baseline.amount_month > 0 ? result.totals.amount_kzt / result.baseline.amount_month : null, 0)} ${t("sim.vsBaseline")}`} />
                <KpiCard tone="scenario" kind="scenario" icon={<Package className="h-4 w-4" />} label={t("sim.totalUnits")} value={result.totals.units} format={(n) => fmtPcs(n)} sub={fmtKg(result.totals.kg)} />
                <KpiCard tone="scenario" kind="scenario" icon={<Sparkles className="h-4 w-4" />} label={<span className="inline-flex items-center gap-1">{t("sim.expectedValue")} <HelpTip term="expectedValue" /></span>} value={result.totals.expected_value_kzt} format={fmtMoneyCompact} />
                <KpiCard icon={<Scale className="h-4 w-4" />} label={<span className="inline-flex items-center gap-1">{t("sim.minPackCost")} <HelpTip term="minPack" /></span>} value={result.totals.min_pack_cost_kzt} format={fmtMoneyCompact} sub={t("sim.minPackCostHint")} />
                <KpiCard tone="danger" icon={<ShieldAlert className="h-4 w-4" />} label={t("sim.highRisk")} value={result.totals.high_risk} format={(n) => fmtNumber(n)} />
                <Card className="px-5 py-4">
                  <div className="text-[13px] font-medium text-ink-muted">{t("sim.riskCounts")}</div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Badge tone="success">{t("risk.low")} {riskCounts.low}</Badge>
                    <Badge tone="warning">{t("risk.medium")} {riskCounts.medium}</Badge>
                    <Badge tone="danger">{t("risk.high")} {riskCounts.high}</Badge>
                  </div>
                  <div className="mt-2 text-[12px] text-ink-muted">
                    {t("sim.baseline")}: {fmtNumber(result.baseline.n_skus)} SKU → {fmtNumber(result.baseline.n_skus + items.filter((i) => i.eligible).length)} SKU
                  </div>
                </Card>
              </div>

            </motion.div>
          )}
          {recalculating && !result && (
            <div role="status" className="flex items-center gap-2 text-[12.5px] text-ink-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> {t("sim.running")}
            </div>
          )}
        </div>
      </div>

      {result && (
<Card className="overflow-hidden">
      <CardHeader title={t("sim.items")} actions={<KindBadge kind="scenario" />} className="pb-4" />
      <Table>
        <THead>
          <tr>
            <TH className="min-w-[240px]">{t("common.product")}</TH>
            <TH className="text-right">{t("common.unitsShort")}{t("common.perMonthShort")}</TH>
            <TH className="text-right">₸{t("common.perMonthShort")}</TH>
            <TH className="hidden text-right lg:table-cell">{t("common.kg")}</TH>
            <TH className="text-right">{t("common.minPack")}</TH>
            <TH className="hidden md:table-cell">{t("recs.packs2m")}</TH>
            <TH className="text-right">
              <span className="inline-flex items-center gap-0.5">{t("forecast.pPack")} <HelpTip term="pPack" /></span>
            </TH>
            <TH>{t("common.risk")}</TH>
            <TH className="hidden xl:table-cell">{t("sim.note")}</TH>
          </tr>
        </THead>
        <TBody>
          {items.map((i) => (
            <TR key={i.sku_id} className={cn(!i.eligible && "bg-danger-soft/50")}>
              <TD>
                <div className="flex items-center gap-2.5">
                  <GroupIcon group={i.group} />
                  <div className="min-w-0">
                    <div className="font-medium text-ink">{i.sku_name}</div>
                <div className="flex items-center gap-1 text-[11.5px] text-ink-muted">
                  {dlGroup(i.group)}
                  {!i.eligible && <Badge tone="danger">{t("sim.ineligible")}</Badge>}
                </div>
                  </div>
                </div>
              </TD>
              <TD className="text-right tabular-nums">{fmtQty(i.units)}</TD>
              <TD className="text-right font-semibold tabular-nums text-ink">{fmtMoneyCompact(i.amount_kzt)}</TD>
              <TD className="hidden text-right tabular-nums lg:table-cell">{fmtKg(i.kg)}</TD>
              <TD className="text-right tabular-nums">
                {fmtNumber(i.min_pack)}
                {i.min_pack_cost_kzt != null && <div className="text-[11px] text-ink-muted">{fmtMoneyCompact(i.min_pack_cost_kzt)}</div>}
              </TD>
              <TD className="hidden md:table-cell">
                <PacksMeter packs={i.packs_2m} />
              </TD>
              <TD className="text-right tabular-nums">{i.p_pack == null ? "—" : fmtProb(i.p_pack)}</TD>
              <TD>
                <RiskBadge risk={i.risk} />
              </TD>
              <TD className="hidden max-w-[360px] text-[12.5px] text-ink-soft xl:table-cell">
                <Tooltip content={i.note && i.note.length > 60 ? i.note : undefined}>
                  <span className="line-clamp-2">{i.note || "—"}</span>
                </Tooltip>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
      )}

      {saved.length > 0 && (
        <Card className="overflow-hidden" id="saved-scenarios">
          <CardHeader
            title={t("sim.compare")}
            subtitle={saved.length > 1 ? `${t("sim.savedHint")} · ${t("sim.bestHint")}` : t("sim.savedHint")}
            actions={<KindBadge kind="scenario" />}
            className="pb-3"
          />
          <div className="grid grid-cols-1 gap-3 px-5 pb-5 md:grid-cols-3">
            <AnimatePresence>
              {saved.map((s, idx) => (
                <motion.div
                  key={s.id}
                  layout
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  className="rounded-lg border border-line bg-surface p-4"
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
                    <Button size="icon-sm" variant="tertiary" aria-label={t("sim.remove")} onClick={() => removeScenario(s.id, `${t("sim.scenario")} ${idx + 1}`)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-[12.5px]">
                    <dt className="text-ink-muted">{t("sim.totalAmount")}</dt>
                    <dd className="text-right font-semibold tabular-nums text-scenario">
                      <Best on={best(s, "amount_kzt", "max")} /> {fmtMoneyCompact(s.result.totals.amount_kzt)}
                    </dd>
                    <dt className="text-ink-muted">{t("sim.totalUnits")}</dt>
                    <dd className="text-right tabular-nums">{fmtPcs(s.result.totals.units)}</dd>
                    <dt className="text-ink-muted">{t("sim.expectedValue")}</dt>
                    <dd className="text-right tabular-nums">
                      <Best on={best(s, "expected_value_kzt", "max")} /> {fmtMoneyCompact(s.result.totals.expected_value_kzt)}
                    </dd>
                    <dt className="text-ink-muted">{t("sim.minPackCost")}</dt>
                    <dd className="text-right tabular-nums">
                      <Best on={best(s, "min_pack_cost_kzt", "min")} /> {fmtMoneyCompact(s.result.totals.min_pack_cost_kzt)}
                    </dd>
                    <dt className="text-ink-muted">{t("sim.highRisk")}</dt>
                    <dd className="text-right tabular-nums">
                      <Best on={best(s, "high_risk", "min")} /> {fmtNumber(s.result.totals.high_risk)}
                    </dd>
                    <dt className="text-ink-muted">{t("sim.baseline")}</dt>
                    <dd className="text-right tabular-nums text-ink-soft">{fmtMoneyCompact(s.result.baseline.amount_month)}</dd>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {arr<SimulateItem>(s.result.items).map((i) => (
                      <Badge key={i.sku_id} tone={i.risk === "high" ? "danger" : "outline"} title={i.sku_name}>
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
