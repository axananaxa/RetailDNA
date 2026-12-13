import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { CalendarRange, History, ShieldCheck, Target } from "lucide-react";
import { useT } from "@/i18n";
import { blockData, useDnsQuality, useIntervalsQuality, useReplay, useSeason } from "@/hooks/queries";
import type { CommercialBlock } from "@/types/commercial";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ApiTextNote } from "@/components/HelpTip";
import { EChart } from "@/components/charts/EChart";
import { axisCommon, baseTooltip, chartColors, legendCommon } from "@/components/charts/theme";
import { fmtMoney, fmtMoneyCompact, fmtNumber, fmtPct } from "@/utils/format";
import { cn } from "@/utils/cn";
import { dlGroup } from "@/i18n/data";
import { BlockNotes, BlockStatus } from "./BlockNotes";

const ci = (c: [number, number] | undefined | null, f: (n: number) => string) => (c && c.length === 2 ? ` [${f(c[0])}; ${f(c[1])}]` : "");

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "historical" | "forecast" | "scenario" }) {
  return (
    <div className="rounded-lg border border-line bg-surface p-3">
      <div className="text-[12px] font-medium leading-4 text-ink-muted">{label}</div>
      <div className={cn("mt-1 text-[18px] font-semibold tabular-nums", tone === "forecast" ? "text-forecast-strong" : tone === "scenario" ? "text-scenario" : "text-ink")}>{value}</div>
      {sub && <div className="mt-0.5 text-[12px] leading-4 tabular-nums text-ink-muted">{sub}</div>}
    </div>
  );
}

function Shell<T>({ block, title, icon, children, id }: { block: CommercialBlock<T>; title: string; icon: React.ReactNode; children: React.ReactNode; id: string }) {
  return (
    <Card data-commercial={id}>
      <CardHeader title={title} subtitle={block.headline_ru ?? undefined} icon={icon} actions={<BlockStatus block={block} />} />
      <CardBody className="space-y-4">
        {block.headline_ru && <ApiTextNote />}
        {children}
        <BlockNotes block={block} />
      </CardBody>
    </Card>
  );
}

/* ---------- D1 Replay (historical) ---------- */
export function ReplayBlock() {
  const t = useT();
  const q = useReplay();
  const b = q.data ?? null;
  const d = blockData(b);
  const curve = (d?.threshold_curve ?? []);
  const [ti, setTi] = useState<number | null>(null);
  const option = useMemo<EChartsOption | null>(() => {
    if (!curve.length) return null;
    return {
      grid: { left: 4, right: 16, top: 34, bottom: 4, containLabel: true },
      legend: { ...legendCommon, top: 0, left: 0 },
      tooltip: { ...baseTooltip, valueFormatter: (v: unknown) => fmtPct(Number(v), 0) },
      xAxis: { type: "category", data: curve.map((p) => fmtNumber(p.threshold, 2)), name: t("com.threshold"), nameLocation: "middle", nameGap: 26, ...axisCommon },
      yAxis: { type: "value", min: 0, max: 1, ...axisCommon, axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => fmtPct(v, 0) } },
      series: [
        { name: t("com.frozenRemoved"), type: "line", data: curve.map((p) => p.frozen_removed_share), lineStyle: { color: chartColors.positive }, itemStyle: { color: chartColors.positive } },
        { name: t("com.salesKept"), type: "line", data: curve.map((p) => p.sales_kept_share), lineStyle: { color: chartColors.history }, itemStyle: { color: chartColors.history } },
        { name: t("com.placementsKept"), type: "line", data: curve.map((p) => p.placements_kept_share), lineStyle: { color: chartColors.muted, type: "dashed" }, itemStyle: { color: chartColors.muted } },
      ],
    };
  }, [curve, t]);
  if (!b || !d) return null;
  const m = d.money;
  const pol = [m.rep_policy, m.model_filter, m.group_rule].filter(Boolean);
  const sel = ti === null ? null : curve[ti];
  return (
    <Shell block={b} id="replay" title={t("com.replayTitle", { period: d.period_ru })} icon={<History className="h-4 w-4" />}>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label={t("com.utilityGain")} value={`${m.utility_gain_kzt >= 0 ? "+" : "−"}${fmtMoneyCompact(Math.abs(m.utility_gain_kzt))}`} sub={t("com.ci95") + ci(m.utility_gain_ci95_kzt, fmtMoneyCompact)} />
        <Stat label={t("com.historyPlacements")} value={fmtNumber(d.history.n_placements)} sub={t("com.failShare", { v: fmtPct(d.history.fail_share, 0) })} />
        <Stat label={t("com.historyFrozen")} value={fmtMoneyCompact(d.history.frozen_kzt)} />
        <Stat label="AUC" value={fmtNumber(d.filter.auc, 3)} sub={t("com.ci95") + ci(d.filter.ci95?.auc, (n) => fmtNumber(n, 3))} />
      </div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[560px] text-[13px]">
          <thead className="bg-subtle text-[12px] text-ink-muted">
            <tr>
              <th className="px-3 py-2 text-left font-medium">{t("com.policy")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("com.placements")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("com.frozen")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("com.shipments23")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("com.utility")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {pol.map((p) => (
              <tr key={p.label_ru}>
                <td className="px-3 py-2 text-ink">{p.label_ru}</td>
                <td className="px-3 py-2 text-right">{fmtNumber(p.placements)}</td>
                <td className="px-3 py-2 text-right">{fmtMoney(p.frozen_kzt)}</td>
                <td className="px-3 py-2 text-right">{fmtMoney(p.shipments_kzt)}</td>
                <td className="px-3 py-2 text-right font-medium">{fmtMoney(p.utility_kzt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-ink-muted">{t("com.utilityDef")}</p>
      {option && (
        <div>
          <EChart option={option} height={220} ariaLabel={t("com.thresholdCurve")} />
          <label className="mt-2 block text-[12.5px] text-ink-soft">
            {t("com.thresholdView")}
            <input
              type="range"
              min={0}
              max={curve.length - 1}
              step={1}
              value={ti ?? curve.findIndex((p) => p.threshold >= d.filter.threshold)}
              onChange={(e) => setTi(Number(e.target.value))}
              className="ml-2 h-8 w-48 align-middle accent-[rgb(var(--c-primary))]"
              aria-label={t("com.thresholdView")}
            />
          </label>
          {sel && (
            <p className="text-[12.5px] tabular-nums text-ink-soft" role="status">
              {t("com.thresholdPoint", { th: fmtNumber(sel.threshold, 2), fr: fmtPct(sel.frozen_removed_share, 0), sk: fmtPct(sel.sales_kept_share, 0), pk: fmtPct(sel.placements_kept_share, 0) })}
            </p>
          )}
        </div>
      )}
      <p className="text-[12px] text-ink-muted">
        {t("com.criterion")}: AUC ≥ {fmtNumber(d.criterion.auc_min, 2)}, {t("com.frozenRemoved").toLowerCase()} ≥ {fmtPct(d.criterion.frozen_removed_min, 0)}, {t("com.salesKept").toLowerCase()} ≥ {fmtPct(d.criterion.sales_kept_min, 0)} —{" "}
        <b className={d.criterion.passed ? "text-success-strong" : "text-danger-strong"}>{d.criterion.passed ? t("com.passed") : t("com.notPassed")}</b>
      </p>
    </Shell>
  );
}

/* ---------- 2. Do Not Sell quality (historical + forecast) ---------- */
export function DnsQualityBlock() {
  const t = useT();
  const b = useDnsQuality().data ?? null;
  const d = blockData(b);
  if (!b || !d) return null;
  const o = d.observed;
  const rc = d.rules_compare;
  return (
    <Shell block={b} id="dns-quality" title={t("com.dnsTitle")} icon={<ShieldCheck className="h-4 w-4" />}>
      <p className="text-[12.5px] leading-[18px] text-ink-soft">{d.faq_criterion_ru}</p>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label={t("com.precisionPairs")} tone="historical" value={fmtPct(o.precision_pairs, 1)} sub={t("com.ci95") + ci(o.ci95?.precision_pairs, (n) => fmtPct(n, 1))} />
        <Stat label={t("com.precisionOutlets")} value={fmtPct(o.precision_outlets, 1)} sub={t("com.ci95") + ci(o.ci95?.precision_outlets, (n) => fmtPct(n, 1))} />
        <Stat label={t("com.pairsChecked")} value={fmtNumber(o.pairs_checked)} sub={t("com.horizon", { m: o.horizon_months })} />
        <Stat label={t("com.falseRefusals")} value={fmtNumber(o.false_refusals)} sub={fmtMoney(o.false_refusal_kzt)} />
      </div>
      <p className="text-[12px] text-ink-muted">{t("com.observedNote")}</p>
      <div className="rounded-lg border border-forecast/25 bg-forecast-soft/40 px-3.5 py-2.5 text-[12.5px] leading-[18px] text-ink-soft" data-dns-forecast>
        <b className="text-forecast-strong">{t("kind.forecast")}:</b>{" "}
        {t("com.currentList", { stocked: fmtNumber(d.current_list.stocked_rows), traps: fmtNumber(d.current_list.trap_rows), p: fmtPct(d.current_list.expected_precision_pairs_estimate, 1) })}{" "}
        {d.current_list.estimate_note_ru}
      </div>
      {rc && (
        <div>
          <h4 className="mb-1.5 text-[13px] font-semibold text-ink">{t("com.rulesTitle")}</h4>
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[560px] text-[13px]">
              <thead className="bg-subtle text-[12px] text-ink-muted">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">{t("com.rule")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("com.precisionAll")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("com.precisionHoldout")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("com.falseRefusalKzt")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {(["R0", "R1", "R2"] as const).filter((k) => rc.rules[k]).map((k) => (
                  <tr key={k} className={cn(rc.choice.rule === k && "bg-primary-subtle/50")}>
                    <td className="px-3 py-2">
                      <b>{k}</b> <span className="text-ink-soft">{rc.rules[k].rule_ru}</span>
                    </td>
                    <td className="px-3 py-2 text-right">{fmtPct(rc.rules[k].all_cutoffs.precision_pairs, 1)}</td>
                    <td className="px-3 py-2 text-right">{fmtPct(rc.rules[k].holdout_2026_08_09.precision_pairs, 1)}</td>
                    <td className="px-3 py-2 text-right">{fmtMoney(rc.rules[k].all_cutoffs.false_refusal_kzt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1.5 text-[12px] leading-[17px] text-ink-muted">
            {t("com.rulesLabel")} {rc.choice.why_ru} {t("com.reductionLabel")}
          </p>
        </div>
      )}
    </Shell>
  );
}

/* ---------- 3. Interval quality P10/P90 (forecast) ---------- */
export function IntervalsQualityBlock() {
  const t = useT();
  const b = useIntervalsQuality().data ?? null;
  const d = blockData(b);
  if (!b || !d) return null;
  return (
    <Shell block={b} id="intervals-quality" title={t("com.intervalsTitle")} icon={<Target className="h-4 w-4" />}>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label={t("com.coverage")} tone="forecast" value={fmtPct(d.coverage, 1)} sub={t("com.nominal", { v: fmtPct(d.nominal, 0) })} />
        <Stat label={t("com.belowP10")} value={fmtPct(d.below_p10, 1)} />
        <Stat label={t("com.aboveP90")} value={fmtPct(d.above_p90, 1)} />
        <Stat label={t("com.groupsCount")} value={fmtNumber((d.by_group ?? []).length)} />
      </div>
      {(d.by_group ?? []).length > 0 && (
        <ul className="grid grid-cols-1 gap-1 text-[12.5px] tabular-nums text-ink-soft sm:grid-cols-2">
          {(d.by_group ?? []).map((g) => (
            <li key={g.group} className="flex justify-between gap-3 border-b border-line py-1">
              <span>{dlGroup(g.group)}</span>
              <span>{fmtPct(g.coverage, 1)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[12px] text-ink-muted">{t("com.intervalsNote")}</p>
    </Shell>
  );
}

/* ---------- 5. Season scenario (scenario) ---------- */
export function SeasonBlock() {
  const t = useT();
  const b = useSeason().data ?? null;
  const d = blockData(b);
  if (!b || !d) return null;
  const sign = (x: number) => `${x >= 0 ? "+" : "−"}${fmtPct(Math.abs(x), 1)}`;
  return (
    <Shell block={b} id="season" title={t("com.seasonTitle", { month: d.month })} icon={<CalendarRange className="h-4 w-4" />}>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <Stat label={t("com.avgJunNov")} tone="historical" value={fmtMoneyCompact(d.total.avg_jun_nov_kzt)} />
        <Stat label={t("com.decScenario")} tone="scenario" value={fmtMoneyCompact(d.total.dec_kzt)} sub={sign(d.total.change_share)} />
        <Stat label={t("com.rowsCurrent")} value={fmtNumber(d.rows)} />
      </div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[520px] text-[13px]">
          <thead className="bg-subtle text-[12px] text-ink-muted">
            <tr>
              <th className="px-3 py-2 text-left font-medium">{t("common.group")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("com.seasonFactor")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("com.visitFactor")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("com.avgJunNov")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("com.decScenario")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {(d.by_group ?? []).map((g) => (
              <tr key={g.group}>
                <td className="px-3 py-2">{dlGroup(g.group)}</td>
                <td className="px-3 py-2 text-right">×{fmtNumber(g.season_factor, 2)}</td>
                <td className="px-3 py-2 text-right">×{fmtNumber(g.visit_factor, 2)}</td>
                <td className="px-3 py-2 text-right">{fmtMoneyCompact(g.avg_jun_nov_kzt)}</td>
                <td className="px-3 py-2 text-right text-scenario">
                  {fmtMoneyCompact(g.dec_kzt)} <span className="text-[11.5px] text-ink-muted">{sign(g.change_share)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
