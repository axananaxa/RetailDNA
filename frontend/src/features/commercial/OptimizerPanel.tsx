import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { AlertTriangle, Calculator, CheckCircle2, Info, RotateCcw, XCircle } from "lucide-react";
import { useT } from "@/i18n";
import { api, ApiError } from "@/services/api";
import { blockData, useFrontier } from "@/hooks/queries";
import type { OptimizeData, OptimizeRequest, LimitUsage } from "@/types/commercial";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Segmented } from "@/components/ui/segmented";
import { KindBadge } from "@/components/KindBadge";
import { HelpTip } from "@/components/HelpTip";
import { EChart } from "@/components/charts/EChart";
import { ChartExpand } from "@/components/charts/ChartExpand";
import { axisCommon, baseTooltip, chartColors, legendCommon } from "@/components/charts/theme";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { fmtMoney, fmtMoneyCompact, fmtNumber, fmtPct, fmtProb, fmtQty } from "@/utils/format";
import { cn } from "@/utils/cn";
import { dlGroup } from "@/i18n/data";
import { BlockNotes } from "./BlockNotes";

type Mode = "rep" | "team";
interface Form {
  mode: Mode;
  scope: "per_rep" | "total";
  budget: string; // ₸, empty = no limit
  risk: string; // ₸, empty = no limit
  minP: number;
  maxPerRep: string;
  maxPerOutlet: string;
}
const DEFAULT: Form = { mode: "rep", scope: "per_rep", budget: "", risk: "", minP: 0.5, maxPerRep: "15", maxPerOutlet: "" };

const num = (s: string): number | null => {
  const v = s.replace(/\s/g, "").replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
};

/** Builds the request; returns field errors instead of sending invalid limits (the API would answer 422). */
function toRequest(f: Form, repId: string | undefined): { req?: OptimizeRequest; errors: Partial<Record<keyof Form, string>> } {
  const errors: Partial<Record<keyof Form, string>> = {};
  const budget = num(f.budget), risk = num(f.risk), mpr = num(f.maxPerRep), mpo = num(f.maxPerOutlet);
  if (budget !== null && (isNaN(budget) || budget < 0)) errors.budget = "nonNegative";
  if (risk !== null && (isNaN(risk) || risk < 0)) errors.risk = "nonNegative";
  if (mpr === null || isNaN(mpr) || mpr < 0 || mpr > 15 || !Number.isInteger(mpr)) errors.maxPerRep = "range015";
  if (mpo !== null && (isNaN(mpo) || mpo < 1 || !Number.isInteger(mpo))) errors.maxPerOutlet = "intMin1";
  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    req: {
      budget_kzt: budget,
      max_risk_kzt: risk,
      scope: f.mode === "rep" ? "per_rep" : f.scope,
      min_p: f.minP,
      max_per_rep: mpr as number,
      max_per_outlet: mpo,
      rep_id: f.mode === "rep" ? repId ?? null : null,
    },
  };
}

const sig = (r: OptimizeRequest | undefined) => JSON.stringify(r ?? null);

/** mip_gap: null = unknown (never shown as 0 %), 0 = proven zero gap. */
export function GapText({ gap }: { gap: number | null | undefined }) {
  const t = useT();
  if (gap === null || gap === undefined) return <span>{t("opt.gapUnknown")}</span>;
  if (gap === 0) return <span>{t("opt.gapZero")}</span>;
  return <span>{t("opt.gapValue", { gap: fmtPct(gap, gap < 0.001 ? 2 : 1) })}</span>;
}

function StatusBanner({ d }: { d: OptimizeData }) {
  const t = useT();
  const st = String(d.status);
  const empty = d.feasible && (d.rows ?? []).length === 0;
  const tone =
    st === "optimal" ? "success" : st === "time_limit" ? "warning" : "danger";
  const Icon = tone === "success" ? CheckCircle2 : tone === "warning" ? AlertTriangle : XCircle;
  const cls = {
    success: "border-success/30 bg-success-soft text-success-strong",
    warning: "border-warning/30 bg-warning-soft text-warning-strong",
    danger: "border-danger/30 bg-danger-soft text-danger-strong",
  }[tone];
  const known = ["optimal", "time_limit", "infeasible", "unbounded", "error"].includes(st);
  return (
    <div role="status" className={cn("flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-[13px] leading-5", cls)} data-opt-status={st}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        <div className="font-semibold">{known ? t(`opt.status_${st}` as "opt.status_optimal") : t("opt.status_unknown", { status: st })}</div>
        <div className="text-ink-soft">
          {known ? t(`opt.statusText_${st}` as "opt.statusText_optimal") : null}
          {d.feasible && (
            <>
              {" "}
              <GapText gap={d.summary?.mip_gap} />.
            </>
          )}
        </div>
        {empty && <div className="mt-1 text-ink">{t("opt.emptyPlan")}</div>}
      </div>
    </div>
  );
}

function Compare({ d }: { d: OptimizeData }) {
  const t = useT();
  const s = d.summary;
  const b = s.baseline;
  const cells: { k: string; label: string; v: number; base: number; fmt: (n: number) => string; help?: React.ReactNode }[] = [
    { k: "n", label: t("opt.placements"), v: s.placements, base: b.placements, fmt: (n) => fmtNumber(n) },
    { k: "ev", label: t("opt.ev"), v: s.expected_value_kzt, base: b.expected_value_kzt, fmt: fmtMoneyCompact, help: <HelpTip term="expectedValue" /> },
    { k: "budget", label: t("opt.budgetUsed"), v: s.budget_used_kzt, base: b.budget_used_kzt, fmt: fmtMoneyCompact },
    { k: "risk", label: t("opt.riskUsed"), v: s.expected_risk_kzt, base: b.expected_risk_kzt, fmt: fmtMoneyCompact },
  ];
  return (
    <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      {cells.map((c) => {
        const delta = c.v - c.base;
        return (
          <div key={c.k} className="rounded-lg border border-line bg-surface p-3" data-opt-kpi={c.k}>
            <dt className="flex items-center gap-0.5 text-[12px] font-medium text-ink-muted">
              {c.label} {c.help}
            </dt>
            <dd className="mt-1 text-[18px] font-semibold tabular-nums text-ink">{c.fmt(c.v)}</dd>
            <dd className="mt-0.5 text-[12px] tabular-nums text-ink-muted">
              {t("opt.baseline")}: {c.fmt(c.base)}
              {delta !== 0 && (
                <span className={cn("ml-1 font-medium", delta < 0 ? "text-ink-soft" : "text-scenario")}>
                  ({delta > 0 ? "+" : "−"}
                  {c.fmt(Math.abs(delta))})
                </span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function UsageBar({ label, used, limit, remaining }: { label: string; used: number; limit: number | null; remaining: number | null }) {
  const t = useT();
  const pct = limit && limit > 0 ? Math.min(1, used / limit) : 0;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[12.5px]">
        <span className="font-medium text-ink">{label}</span>
        <span className="tabular-nums text-ink-muted">
          {fmtMoney(used)} {limit !== null ? `/ ${fmtMoney(limit)}` : `· ${t("opt.noLimit")}`}
        </span>
      </div>
      {limit !== null && (
        <>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink/[0.07]" role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used} aria-label={label}>
            <div className={cn("h-full rounded-full transition-[width] duration-500", pct > 0.98 ? "bg-warning" : "bg-scenario")} style={{ width: `${pct * 100}%` }} />
          </div>
          <div className="mt-1 text-[12px] tabular-nums text-ink-muted">
            {t("opt.remaining")}: {remaining === null ? "—" : fmtMoney(remaining)}
          </div>
        </>
      )}
    </div>
  );
}

function Usage({ rows }: { rows: LimitUsage[] }) {
  const t = useT();
  if (!rows.length) return <p className="text-[12.5px] text-ink-muted">{t("opt.noLimitsSet")}</p>;
  // per_rep may return one row per rep: show the totals + the most constrained reps
  const total = rows.length === 1 ? rows[0] : null;
  const sum = (k: keyof LimitUsage) => rows.reduce((a, r) => a + (typeof r[k] === "number" ? (r[k] as number) : 0), 0);
  const anyNull = (k: keyof LimitUsage) => rows.some((r) => r[k] === null);
  const agg: LimitUsage = total ?? {
    rep_id: null,
    budget_limit_kzt: anyNull("budget_limit_kzt") ? null : sum("budget_limit_kzt"),
    budget_used_kzt: sum("budget_used_kzt"),
    budget_remaining_kzt: anyNull("budget_remaining_kzt") ? null : sum("budget_remaining_kzt"),
    risk_limit_kzt: anyNull("risk_limit_kzt") ? null : sum("risk_limit_kzt"),
    risk_used_kzt: sum("risk_used_kzt"),
    risk_remaining_kzt: anyNull("risk_remaining_kzt") ? null : sum("risk_remaining_kzt"),
  };
  return (
    <div className="space-y-3" data-opt-usage>
      {rows.length > 1 && <div className="text-[12px] text-ink-muted">{t("opt.usageTotalOf", { n: rows.length })}</div>}
      <UsageBar label={t("opt.budgetFirstPacks")} used={agg.budget_used_kzt} limit={agg.budget_limit_kzt} remaining={agg.budget_remaining_kzt} />
      <UsageBar label={t("opt.expectedFrozen")} used={agg.risk_used_kzt} limit={agg.risk_limit_kzt} remaining={agg.risk_remaining_kzt} />
    </div>
  );
}

function FrontierChart({ current }: { current: OptimizeData | null }) {
  const t = useT();
  const fr = useFrontier();
  const d = blockData(fr.data ?? null);
  const pts = (d?.points ?? []).filter((p) => Number.isFinite(p.budget_used_kzt) && Number.isFinite(p.expected_value_kzt));
  const option = useMemo<EChartsOption | null>(() => {
    if (!pts.length) return null;
    const sorted = [...pts].sort((a, b) => a.budget_used_kzt - b.budget_used_kzt);
    return {
      grid: { left: 4, right: 24, top: 36, bottom: 4, containLabel: true },
      legend: { ...legendCommon, top: 0, left: 0 },
      tooltip: {
        ...baseTooltip,
        trigger: "item",
        formatter: (p: unknown) => {
          const x = (p as { data: { raw?: (typeof pts)[number] } }).data?.raw;
          if (!x) return "";
          return `<b>${t("opt.budgetUsed")}: ${fmtMoney(x.budget_used_kzt)}</b><br/>${t("opt.ev")}: ${fmtMoney(x.expected_value_kzt)}<br/>${t("opt.riskUsed")}: ${fmtMoney(x.expected_risk_kzt)}<br/>${t("opt.placements")}: ${fmtNumber(x.placements)}`;
        },
      },
      xAxis: { type: "value", name: t("opt.axisBudget"), nameLocation: "middle", nameGap: 26, ...axisCommon, axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => fmtMoneyCompact(v) } },
      yAxis: { type: "value", ...axisCommon, axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => fmtMoneyCompact(v) } },
      series: [
        {
          name: t("opt.frontierSeries"),
          type: "line",
          smooth: 0.15,
          symbolSize: 6,
          data: sorted.map((x) => ({ value: [x.budget_used_kzt, x.expected_value_kzt], raw: x })),
          lineStyle: { color: chartColors.scenario, width: 2 },
          itemStyle: { color: chartColors.scenario },
        },
        ...(current?.feasible
          ? [
              {
                name: t("opt.yourPlan"),
                type: "scatter" as const,
                symbolSize: 14,
                z: 5,
                data: [{ value: [current.summary.budget_used_kzt, current.summary.expected_value_kzt], raw: { ...current.summary, status: current.status, mip_gap: current.summary.mip_gap } }],
                itemStyle: { color: chartColors.history, borderColor: "#fff", borderWidth: 2 },
              },
            ]
          : []),
      ],
    };
  }, [pts, current, t]);
  if (fr.isLoading) return <Skeleton className="h-[260px] w-full" />;
  if (!option) return null; // frontier block not available -> hidden
  return (
    <div data-opt-frontier>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-[13.5px] font-semibold text-ink">{t("opt.frontierTitle")}</h4>
        <ChartExpand title={t("opt.frontierTitle")} subtitle={t("opt.frontierSub")} option={option} toolbar={<KindBadge kind="scenario" />} />
      </div>
      <EChart option={option} height={260} ariaLabel={t("opt.frontierTitle")} />
      <p className="mt-1 text-[12px] text-ink-muted">{t("opt.frontierSub")}</p>
    </div>
  );
}

function RowsTable({ d }: { d: OptimizeData }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const rows = (d.rows ?? []);
  if (!rows.length) return null;
  const shown = all ? rows : rows.slice(0, 30);
  return (
    <div className="overflow-hidden rounded-lg border border-line" data-opt-rows={rows.length}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-[13px]">
          <thead className="bg-subtle text-[12px] text-ink-muted">
            <tr>
              <th className="px-3 py-2 text-left font-medium">{t("common.rep")}</th>
              <th className="px-3 py-2 text-left font-medium">{t("common.product")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("opt.colUnits")}</th>
              <th className="px-3 py-2 text-right font-medium">P(≥1)</th>
              <th className="px-3 py-2 text-right font-medium">{t("opt.colFirstPack")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("opt.ev")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("opt.colFrozen")}</th>
              <th className="px-3 py-2 text-left font-medium">{t("opt.colPlan")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.map((r) => (
              <tr key={`${r.rep_id}-${r.outlet_id}-${r.sku_id}`}>
                <td className="px-3 py-2 tabular-nums text-ink-soft">{r.rep_id}</td>
                <td className="px-3 py-2">
                  <div className="font-medium text-ink" title={r.sku_name}>{r.sku_name}</div>
                  <div className="text-[12px] text-ink-muted">
                    {r.sku_id} · {r.outlet_id} · {dlGroup(r.group)}
                  </div>
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-forecast-strong">{fmtQty(r.units)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{fmtProb(r.p_pack)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{fmtMoney(r.first_pack_cost_kzt)}</td>
                <td className="px-3 py-2 text-right font-medium tabular-nums">{fmtMoney(r.expected_value_kzt)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-ink-soft">{fmtMoney(r.expected_frozen_kzt)}</td>
                <td className="px-3 py-2">
                  <Badge tone={r.in_official_plan ? "outline" : "primary"} className="h-5 whitespace-nowrap">
                    {r.in_official_plan ? t("opt.inOfficial") : t("opt.notInOfficial")}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 30 && (
        <div className="border-t border-line px-3 py-2">
          <Button variant="tertiary" size="sm" onClick={() => setAll((a) => !a)}>
            {all ? t("opt.showLess") : t("opt.showAll", { n: rows.length })}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Scenario optimizer (POST /api/commercial/optimize). Never changes the official plan or submission.
 * Stale protection: a result is shown as current only if it was computed for the parameters now in the form;
 * a newer run aborts the previous request.
 */
export function OptimizerPanel({ repId }: { repId: string | undefined }) {
  const t = useT();
  const toast = useToast();
  const [form, setForm] = useState<Form>(DEFAULT);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const ctrl = useRef<AbortController | null>(null);
  const opt = useMutation({
    mutationFn: (req: OptimizeRequest) => {
      ctrl.current?.abort();
      ctrl.current = new AbortController();
      return api.optimize(req, ctrl.current.signal);
    },
    onError: (e) => {
      if ((e as Error)?.name === "AbortError") return;
      const st = e instanceof ApiError ? e.status : 0;
      toast.show({ tone: "error", key: "optimize", title: st === 422 ? t("opt.err422") : st === 404 ? t("opt.err404") : t("toast.requestFailed"), description: (e as Error).message });
    },
  });
  useEffect(() => () => ctrl.current?.abort(), []);
  // a different rep selected in the page header = new context: drop the old result
  useEffect(() => {
    opt.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repId]);

  const current = toRequest(form, repId);
  const block = opt.data;
  const d = block && block.available ? block.data : null;
  const fresh = !!opt.variables && sig(opt.variables) === sig(current.req);
  const busy = opt.isPending;

  const run = () => {
    const r = toRequest(form, repId);
    setErrors(r.errors);
    if (!r.req) return;
    opt.mutate(r.req);
  };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const field = (k: "budget" | "risk" | "maxPerRep" | "maxPerOutlet", label: string, hint: string, placeholder: string) => (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-medium text-ink-muted">{label}</span>
      <input
        inputMode="numeric"
        value={form[k]}
        onChange={(e) => set(k, e.target.value)}
        placeholder={placeholder}
        aria-invalid={!!errors[k] || undefined}
        aria-describedby={`opt-${k}-hint`}
        className={cn(
          "h-11 w-full rounded-md border bg-surface px-3 text-[14px] tabular-nums text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-primary sm:h-10",
          errors[k] ? "border-danger" : "border-line-strong",
        )}
      />
      <span id={`opt-${k}-hint`} className={cn("mt-1 block text-[11.5px] leading-4", errors[k] ? "text-danger-strong" : "text-ink-muted")}>
        {errors[k] ? t(`opt.v_${errors[k]}` as "opt.v_nonNegative") : hint}
      </span>
    </label>
  );

  return (
    <Card data-optimizer>
      <CardHeader
        title={t("opt.title")}
        subtitle={t("opt.subtitle")}
        icon={<Calculator className="h-4 w-4" />}
        actions={<KindBadge kind="scenario" />}
      />
      <CardBody className="space-y-5">
        <div className="flex items-start gap-2 rounded-lg border border-scenario/25 bg-scenario-soft/60 px-3.5 py-2.5 text-[12.5px] leading-[18px] text-ink-soft">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-scenario" aria-hidden />
          {t("opt.disclaimer")}
        </div>

        {/* Form */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-3">
            <div>
              <span className="mb-1.5 block text-[12px] font-medium text-ink-muted">{t("opt.scopeLabel")}</span>
              <Segmented
                ariaLabel={t("opt.scopeLabel")}
                options={[
                  { value: "rep", label: repId ? t("opt.modeRep", { rep: repId }) : t("opt.modeRepNone") },
                  { value: "team", label: t("opt.modeTeam") },
                ]}
                value={form.mode}
                onChange={(v) => set("mode", v as Mode)}
              />
            </div>
            {form.mode === "team" && (
              <div>
                <span className="mb-1.5 block text-[12px] font-medium text-ink-muted">{t("opt.limitsApply")}</span>
                <Segmented
                  ariaLabel={t("opt.limitsApply")}
                  options={[
                    { value: "per_rep", label: t("opt.scopePerRep") },
                    { value: "total", label: t("opt.scopeTotal") },
                  ]}
                  value={form.scope}
                  onChange={(v) => set("scope", v as Form["scope"])}
                />
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {field("budget", t("opt.budgetLabel"), t("opt.budgetHint"), t("opt.noLimit"))}
              {field("risk", t("opt.riskLabel"), t("opt.riskHint"), t("opt.noLimit"))}
            </div>
          </div>
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1.5 flex items-center justify-between text-[12px] font-medium text-ink-muted">
                <span className="inline-flex items-center gap-0.5">
                  {t("opt.minPLabel")} <HelpTip term="pPack" />
                </span>
                <span className="tabular-nums text-ink">{fmtPct(form.minP, 0)}</span>
              </span>
              <input
                type="range"
                min={0.3}
                max={0.95}
                step={0.05}
                value={form.minP}
                onChange={(e) => set("minP", Number(e.target.value))}
                className="h-11 w-full accent-[rgb(var(--c-primary))] sm:h-8"
                aria-label={t("opt.minPLabel")}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              {field("maxPerRep", t("opt.maxPerRep"), t("opt.maxPerRepHint"), "15")}
              {field("maxPerOutlet", t("opt.maxPerOutlet"), t("opt.maxPerOutletHint"), t("opt.noLimit"))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={run} loading={busy} disabled={form.mode === "rep" && !repId} className="max-sm:h-11 max-sm:flex-1">
            {!busy && <Calculator className="h-4 w-4" aria-hidden />}
            {t("opt.run")}
          </Button>
          <Button
            variant="tertiary"
            onClick={() => {
              setForm(DEFAULT);
              setErrors({});
            }}
            className="max-sm:h-11"
          >
            <RotateCcw className="h-4 w-4" aria-hidden /> {t("opt.reset")}
          </Button>
          {d && !fresh && !busy && (
            <span role="status" className="text-[12.5px] text-warning-strong" data-opt-stale>
              {t("opt.staleParams")}
            </span>
          )}
        </div>

        {/* Result */}
        {busy && !d ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : opt.isError && (opt.error as Error)?.name !== "AbortError" ? (
          <div role="alert" className="rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-3 text-[13px] text-danger-strong" data-opt-error={opt.error instanceof ApiError ? opt.error.status : 0}>
            <div className="font-semibold">
              {opt.error instanceof ApiError && opt.error.status === 422 ? t("opt.err422") : opt.error instanceof ApiError && opt.error.status === 404 ? t("opt.err404") : t("toast.requestFailed")}
            </div>
            <div className="mt-0.5 text-ink-soft">{(opt.error as Error).message}</div>
          </div>
        ) : block && !block.available ? (
          <div className="rounded-lg border border-line bg-subtle px-3.5 py-3 text-[13px] text-ink-muted" data-opt-unavailable>
            {t("opt.unavailable")}
          </div>
        ) : d ? (
          <div className={cn("space-y-5 transition-opacity duration-200", (busy || !fresh) && "opacity-60")} aria-busy={busy || undefined}>
            <StatusBanner d={d} />
            {d.feasible && (
              <>
                <Compare d={d} />
                {d.tradeoff && (
                  <ul className="grid grid-cols-1 gap-1.5 text-[12.5px] leading-[18px] text-ink-soft sm:grid-cols-2">
                    <li>
                      {t("opt.addedDropped", { added: fmtNumber(d.tradeoff.added_vs_official), dropped: fmtNumber(d.tradeoff.dropped_vs_official) })}
                    </li>
                    {d.tradeoff.ev_lost_per_1000_kzt_budget_saved !== null && (
                      <li>{t("opt.pricePerBudget", { v: fmtMoney(d.tradeoff.ev_lost_per_1000_kzt_budget_saved) })}</li>
                    )}
                    {d.tradeoff.ev_lost_per_1_kzt_risk_reduced !== null && (
                      <li>{t("opt.pricePerRisk", { v: fmtNumber(d.tradeoff.ev_lost_per_1_kzt_risk_reduced, 2) })}</li>
                    )}
                    <li>
                      {t("opt.solveInfo", { ms: fmtNumber(d.summary.solve_ms), n: fmtNumber(d.summary.n_candidates) })}
                    </li>
                  </ul>
                )}
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
                  <Usage rows={(d.limit_usage ?? [])} />
                  {/* the frontier is for the whole team's budget: a single-rep result is not comparable to it */}
                  <FrontierChart current={fresh && opt.variables?.rep_id == null ? d : null} />
                </div>
                <RowsTable d={d} />
              </>
            )}
            <BlockNotes block={block!} />
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-[13px] text-ink-muted">{t("opt.hint")}</p>
            <FrontierChart current={null} />
          </div>
        )}
      </CardBody>
    </Card>
  );
}
