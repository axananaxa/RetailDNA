import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import type { EChartsOption } from "echarts";
import { BookOpen, BrainCircuit, CheckCircle2, AlertCircle, ArrowDown, ArrowUp, BarChart3, Database, Layers, ListOrdered, Target } from "lucide-react";
import { useModel } from "@/hooks/queries";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlParams } from "@/hooks/useUrlParams";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState } from "@/components/States";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { EChart } from "@/components/charts/EChart";
import { hBarOption, vBarOption } from "@/components/charts/builders";
import { axisCommon, baseTooltip, chartColors, legendCommon } from "@/components/charts/theme";
import { GenericView, useKeyLabel } from "@/features/model/GenericView";
import { fmtNumber, fmtPct, fmtQty, fmtRatio, fmtDate } from "@/utils/format";
import { arr, num } from "@/utils/data";
import { cn } from "@/utils/cn";
import { BarList } from "@/components/BarList";
import type { ModelBreakdown, ModelEntry, ModelLargestError, ModelReport } from "@/types/api";
import { dlFeature, dlGroup, dlModel, dlType } from "@/i18n/data";
import { ApiTextNote, HelpTip } from "@/components/HelpTip";
import { ChartExpand } from "@/components/charts/ChartExpand";
import { useExplainedByLgbmPart } from "@/hooks/useExplainScope";
import { IntervalsQualityBlock } from "@/features/commercial/CommercialBlocks";

type MetricKey = "logmae" | "ratio_x" | "wape" | "within30" | "pred_actual";
const METRICS: { key: MetricKey; label: string; pct?: boolean; lowerBetter?: boolean }[] = [
  { key: "logmae", label: "logMAE", lowerBetter: true },
  { key: "ratio_x", label: "×", lowerBetter: true },
  { key: "wape", label: "WAPE", pct: true, lowerBetter: true },
  { key: "within30", label: "±30%", pct: true },
  { key: "pred_actual", label: "pred/actual" },
];

const fmtMetric = (k: MetricKey, v: unknown) => {
  const n = num(v);
  if (n === null) return "—";
  if (k === "wape" || k === "within30") return fmtPct(n, 1);
  if (k === "ratio_x") return `×${fmtRatio(n)}`;
  return fmtRatio(n, 3);
};

function FeatureBars({ features }: { features: ModelReport["feature_importance"] }) {
  const rows = [...features].sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0)).slice(0, 15);
  const max = Math.max(1e-9, ...rows.map((r) => r.importance ?? 0));
  return (
    <ul className="space-y-2">
      {rows.map((f, i) => (
        <li key={f.feature}>
          <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
            <span className="min-w-0 truncate text-ink" title={f.feature}>
              {dlFeature(f.feature, f.label)}
            </span>
            <span className="shrink-0 tabular-nums text-ink-muted">{fmtPct(f.importance, 1)}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
            <motion.div
              className="h-full rounded-full bg-primary"
              initial={{ width: 0 }}
              animate={{ width: `${((f.importance ?? 0) / max) * 100}%` }}
              transition={{ duration: 0.6, delay: i * 0.03, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Breakdown({ rows, keyName }: { rows: ModelBreakdown[]; keyName: "group" | "type" | "segment" | "history" }) {
  const t = useT();
  const label = (r: ModelBreakdown) => {
    const o = r as unknown as Record<string, unknown>;
    const v = o[keyName] ?? Object.entries(o).find(([k, x]) => typeof x === "string" && k !== "n")?.[1];
    const s = String(v ?? "—");
    return keyName === "group" ? dlGroup(s) : keyName === "type" ? dlType(s) : s;
  };
  const option = useMemo(
    () =>
      vBarOption(
        rows.map(label),
        [
          { name: t("model.modelSeries"), data: rows.map((r) => num(r.model?.logmae)), color: chartColors.forecast },
          { name: t("model.baselineSeries"), data: rows.map((r) => num(r.baseline?.logmae)), color: chartColors.baseline },
        ],
        { legend: true, valueFormat: (v) => fmtRatio(v) },
      ),
    [rows, t], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (!rows.length) return <EmptyState compact />;
  return (
    <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_1.1fr]">
      <EChart option={option} height={260} />
      <div className="overflow-hidden rounded-lg border border-line">
        <Table>
          <THead>
            <tr>
              <TH>{keyName === "group" ? t("common.group") : keyName === "type" ? t("common.type") : keyName === "history" ? t("model.byHistory") : t("model.byAge")}</TH>
              <TH className="text-right">{t("model.nPairs")}</TH>
              <TH className="text-right">logMAE</TH>
              <TH className="text-right">{t("model.baselineSeries")}</TH>
              <TH className="text-right">WAPE</TH>
              <TH className="text-right">±30%</TH>
              <TH className="text-right">{t("model.predActual")}</TH>
            </tr>
          </THead>
          <TBody>
            {rows.map((r, i) => {
              const better = num(r.model?.logmae) !== null && num(r.baseline?.logmae) !== null && r.model.logmae < r.baseline.logmae;
              return (
                <TR key={i}>
                  <TD className="font-medium">{label(r)}</TD>
                  <TD className="text-right tabular-nums text-ink-muted">{fmtNumber(r.n)}</TD>
                  <TD className={cn("text-right tabular-nums font-semibold", better ? "text-success-strong" : "text-danger-strong")}>{fmtMetric("logmae", r.model?.logmae)}</TD>
                  <TD className="text-right tabular-nums text-ink-muted">{fmtMetric("logmae", r.baseline?.logmae)}</TD>
                  <TD className="text-right tabular-nums">{fmtMetric("wape", r.model?.wape)}</TD>
                  <TD className="text-right tabular-nums">{fmtMetric("within30", r.model?.within30)}</TD>
                  <TD className="text-right tabular-nums">{fmtMetric("pred_actual", r.model?.pred_actual)}</TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </div>
    </div>
  );
}

const TABS = ["quality", "compare", "explain", "errors", "data", "checks"] as const;
type ModelTab = (typeof TABS)[number];

/** Plain-language explanation of the metrics shown on this page (no numbers — those come from the API). */
function Glossary({ n }: { n?: number | null }) {
  const t = useT();
  const items = [
    { term: "LogMAE", text: t("model.gl_logmae") },
    { term: t("model.ratio"), text: t("model.gl_ratio") },
    { term: "WAPE", text: t("model.gl_wape") },
    { term: t("model.within30"), text: t("model.gl_within30") },
    { term: t("model.predActual"), text: t("model.gl_predActual") },
    { term: t("model.gl_cvTerm"), text: t("model.gl_cv", { n: typeof n === "number" ? fmtNumber(n) : "—" }) },
  ];
  return (
    <Card>
      <CardHeader title={t("model.gl_title")} subtitle={t("model.gl_subtitle")} icon={<BookOpen className="h-4 w-4" />} />
      <CardBody>
        <dl className="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => (
            <div key={i.term}>
              <dt className="text-[13.5px] font-semibold text-ink">{i.term}</dt>
              <dd className="mt-1 text-[13px] leading-5 text-ink-soft">{i.text}</dd>
            </div>
          ))}
        </dl>
      </CardBody>
    </Card>
  );
}

export default function ModelPage() {
  const t = useT();
  const lgbmPart = useExplainedByLgbmPart();
  const { get, set } = useUrlParams();
  const tabParam = get("tab") as ModelTab;
  const tab: ModelTab = TABS.includes(tabParam) ? tabParam : "quality";
  const metricLabel = (k: MetricKey, fallback: string) =>
    k === "within30" ? t("model.within30") : k === "ratio_x" ? t("model.ratio") : k === "pred_actual" ? t("model.predActual") : fallback;
  const { data, isLoading, error, refetch } = useModel();
  const keyLabel = useKeyLabel();
  const [metric, setMetric] = useState<MetricKey>("logmae");
  const [breakdown, setBreakdown] = useState<"group" | "type" | "age" | "history">("group");

  const report = data as ModelReport | undefined;
  const models = arr<ModelEntry>(report?.models);
  const selected = report?.selected;
  const largest = arr<ModelLargestError>(report?.largest_errors);
  const kcomp = arr<NonNullable<ModelReport["segmentation"]>["k_comparison"][number]>(report?.segmentation?.k_comparison);
  const features = arr<ModelReport["feature_importance"][number]>(report?.feature_importance);
  const calib = arr<ModelReport["p_pack_calibration"][number]>(report?.p_pack_calibration);
  const notes = arr<string>(report?.notes);

  const metricOpt = useMemo(() => {
    const m = METRICS.find((x) => x.key === metric)!;
    const opt = hBarOption(
      models.map((x) => dlModel(x.name, x.label)),
      [{ name: metricLabel(m.key, m.label), data: models.map((x) => num((x as unknown as Record<string, unknown>)[metric])), color: chartColors.historicalLight, format: (v) => fmtMetric(metric, v) }],
      { valueFormat: (v) => fmtMetric(metric, v), labelWidth: 210, showValues: true },
    );
    (opt.series as { data: unknown[] }[])[0].data = models.map((x) => ({
      value: num((x as unknown as Record<string, unknown>)[metric]),
      itemStyle: { color: x.name === selected ? chartColors.forecast : x.name === "baseline" ? chartColors.baseline : chartColors.mutedFill },
    }));
    return opt;
  }, [models, metric, selected, t]); // t: model names on the axis follow the UI language
  const metricTabs = (
    <Tabs value={metric} onValueChange={(v) => setMetric(v as MetricKey)} className="max-w-full">
      <TabsList>
        {METRICS.map((m) => (
          <TabsTrigger key={m.key} value={m.key} className="h-7 px-2.5 text-[12px]">
            {metricLabel(m.key, m.label)}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );

  // Numeric metrics present in k_comparison (e.g. s2_logmae). None → no chart (an axis-less chart crashes ECharts).
  const segKeys = useMemo(
    () => Array.from(new Set(kcomp.flatMap((r) => Object.keys(r).filter((k) => k !== "k" && typeof (r as Record<string, unknown>)[k] === "number")))),
    [kcomp],
  );
  const segOpt = useMemo<EChartsOption>(() => {
    const keys = segKeys;
    const chosen = report?.segmentation?.chosen_k;
    return {
      grid: { left: 4, right: 12, top: 34, bottom: 4, containLabel: true },
      legend: { ...legendCommon, top: 0, left: 0 },
      tooltip: { ...baseTooltip },
      xAxis: { type: "category", data: kcomp.map((r) => `k=${r.k}`), ...axisCommon, splitLine: { show: false } },
      yAxis: keys.map((_, i) => ({ type: "value" as const, ...axisCommon, axisLine: { show: false }, splitLine: i ? { show: false } : axisCommon.splitLine, min: 0 })).slice(0, 2),
      series: keys.slice(0, 2).map((k, i) => ({
        name: keyLabel(k),
        type: "line" as const,
        yAxisIndex: i,
        data: kcomp.map((r) => num((r as Record<string, unknown>)[k])),
        smooth: 0.2,
        symbolSize: 7,
        lineStyle: { width: 2, color: i ? chartColors.secondary : chartColors.forecast },
        itemStyle: { color: i ? chartColors.secondary : chartColors.forecast },
        markLine:
          i === 0 && typeof chosen === "number"
            ? { symbol: "none", silent: true, lineStyle: { color: chartColors.ink, type: "dashed" as const }, label: { formatter: `k=${chosen}`, color: chartColors.ink }, data: [{ xAxis: `k=${chosen}` }] }
            : undefined,
      })),
    };
  }, [kcomp, segKeys, report?.segmentation?.chosen_k]); // eslint-disable-line react-hooks/exhaustive-deps

  const calibOpt = useMemo<EChartsOption>(
    () => ({
      grid: { left: 4, right: 16, top: 34, bottom: 24, containLabel: true },
      legend: { ...legendCommon, top: 0, left: 0 },
      tooltip: {
        ...baseTooltip,
        formatter: (ps: unknown) => {
          const p = ps as { dataIndex: number }[];
          const r = calib[p[0]?.dataIndex ?? 0];
          return r ? `<b>${r.bin}</b><br/>${t("model.predicted")}: <b>${fmtPct(r.predicted, 0)}</b><br/>${t("model.observed")}: <b>${fmtPct(r.observed, 0)}</b><br/>n = ${fmtNumber(r.n)}` : "";
        },
      },
      xAxis: { type: "category", data: calib.map((c) => c.bin), ...axisCommon, splitLine: { show: false } },
      yAxis: { type: "value", min: 0, max: 1, ...axisCommon, axisLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => fmtPct(v, 0) } },
      series: [
        { name: t("model.observed"), type: "bar", data: calib.map((c) => c.observed), barMaxWidth: 30, itemStyle: { color: chartColors.history, borderRadius: [4, 4, 0, 0] } },
        {
          name: t("model.predicted"),
          type: "line",
          data: calib.map((c) => c.predicted),
          symbolSize: 7,
          lineStyle: { color: chartColors.forecast, type: "dashed", width: 2 },
          itemStyle: { color: chartColors.forecast },
        },
      ],
    }),
    [calib, t],
  );

  if (isLoading) return <PageSkeleton />;
  if (error || !report) {
    return (
      <>
        <PageHeader title={t("model.title")} subtitle={t("model.subtitle")} />
        <Card>
          <ErrorState error={error ?? new Error(t("common.empty"))} onRetry={() => refetch()} />
        </Card>
      </>
    );
  }

  const sel = models.find((m) => m.name === selected);
  const base = models.find((m) => m.name === "baseline");
  const rawReport = report as unknown as Record<string, unknown>;
  const historyRows = arr<ModelBreakdown>(rawReport.by_group_history);
  const breakdownRows =
    breakdown === "group" ? arr<ModelBreakdown>(report.by_group) : breakdown === "type" ? arr<ModelBreakdown>(report.by_type) : breakdown === "history" ? historyRows : arr<ModelBreakdown>(report.by_outlet_age);
  const KNOWN = new Set(["selected", "generated_at", "models", "by_group", "by_type", "by_outlet_age", "by_group_history", "largest_errors", "selection_bias", "segmentation", "feature_importance", "data_quality", "p_pack_calibration", "p_pack_brier", "p_pack_brier_constant", "notes"]);
  const extras = Object.fromEntries(Object.entries(rawReport).filter(([k]) => !KNOWN.has(k)));
  const segExtras = Object.fromEntries(Object.entries((report.segmentation ?? {}) as Record<string, unknown>).filter(([k]) => !["k_comparison", "chosen_k", "stability"].includes(k)));
  const brier = num(rawReport.p_pack_brier);
  const brierConst = num(rawReport.p_pack_brier_constant);
  const stability = report.segmentation?.stability;

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title={t("model.title")}
        subtitle={t("model.subtitle")}
        badges={
          <>
            {selected ? (
              <Badge tone="forecast" className="h-auto min-h-[22px] max-w-full shrink whitespace-normal py-1 leading-4">
                <BrainCircuit className="h-3.5 w-3.5" aria-hidden /> {t("model.selected")}: {dlModel(selected, sel?.label)}
              </Badge>
            ) : null}
            {typeof rawReport.generated_at === "string" && (
              <Badge tone="outline" className="tabular-nums">
                {t("model.reportDate", { date: fmtDate(rawReport.generated_at) })}
              </Badge>
            )}
          </>
        }
      />

      {sel && base && (
        <Card>
          <CardHeader title={<span className="inline-flex items-center gap-1.5">{t("model.heroTitle")} <HelpTip term="logmae" /> <HelpTip term="baseline" /></span>} subtitle={t("model.heroText")} icon={<Target className="h-4 w-4" />} />
          <CardBody className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr] lg:items-center">
            <div>
              {num(base.logmae) !== null && num(sel.logmae) !== null && base.logmae > 0 && (
                <div className="text-[30px] font-bold leading-9 tracking-[-0.02em] text-ink">
                  {t("model.errorReduction", { pct: fmtPct(1 - sel.logmae / base.logmae, 0) })}
                </div>
              )}
              <p className="mt-1 text-[13px] text-ink-muted">{t("model.errorReductionNote")}</p>
              <p className="mt-3 text-[13px] text-ink-soft">{t("model.validationNote", { n: fmtNumber(sel.n) })} <HelpTip term="oof" /></p>
            </div>
            <BarList
              items={[
                { key: "base", label: dlModel(base.name, base.label), value: base.logmae, display: `LogMAE ${fmtMetric("logmae", base.logmae)}`, color: chartColors.baseline, sub: `${t("model.ratio")}: ${fmtMetric("ratio_x", base.ratio_x)} · ${t("model.within30")}: ${fmtMetric("within30", base.within30)}` },
                { key: "sel", label: dlModel(sel.name, sel.label), value: sel.logmae, display: `LogMAE ${fmtMetric("logmae", sel.logmae)}`, color: chartColors.forecast, sub: `${t("model.ratio")}: ${fmtMetric("ratio_x", sel.ratio_x)} · ${t("model.within30")}: ${fmtMetric("within30", sel.within30)}` },
              ]}
            />
          </CardBody>
        </Card>
      )}

      {sel && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
          {METRICS.map((m) => {
            const v = num((sel as unknown as Record<string, unknown>)[m.key]);
            const b = base ? num((base as unknown as Record<string, unknown>)[m.key]) : null;
            const better = v !== null && b !== null ? (m.lowerBetter ? v < b : m.key === "pred_actual" ? Math.abs(1 - v) < Math.abs(1 - b) : v > b) : null;
            return (
              <Card key={m.key} className="min-w-0 px-3.5 py-3 sm:px-5 sm:py-4">
                <div className="flex items-center justify-between gap-2 text-[13px] font-medium text-ink-muted">
                  <span className="inline-flex items-center gap-0.5">
                    {metricLabel(m.key, m.label)}
                    {(m.key === "logmae" || m.key === "wape") && <HelpTip term={m.key} />}
                  </span>
                  {m.lowerBetter && <span className="text-[11.5px] font-normal text-ink-muted">{t("model.lowerBetter")}</span>}
                </div>
                <div className="mt-2 text-[20px] font-bold leading-[26px] tracking-[-0.02em] tabular-nums text-ink sm:text-[26px] sm:leading-8">{fmtMetric(m.key, v)}</div>
                {b !== null && (
                  <div className={cn("mt-1 flex items-center gap-1 text-[12.5px] tabular-nums", better ? "text-success-strong" : better === false ? "text-danger-strong" : "text-ink-muted")}>
                    {better === true &&
                      (m.key === "pred_actual" ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                      ) : m.lowerBetter ? (
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                      ) : (
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                      ))}
                    {t("model.baselineSeries")}: {fmtMetric(m.key, b)}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Tabs value={tab} onValueChange={(v) => set({ tab: v === "quality" ? null : v })}>
        <TabsList variant="underline" className="grid grid-cols-2 gap-x-2 sm:grid-cols-3 lg:flex">
          {TABS.map((x) => (
            <TabsTrigger key={x} value={x}>
              {t(`model.tab_${x}`)}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="quality" className="space-y-4">
          <IntervalsQualityBlock />
          <Glossary n={sel?.n} />
    <Card>
            <CardHeader
              title={breakdown === "group" ? t("model.byGroup") : breakdown === "type" ? t("model.byType") : breakdown === "history" ? t("model.byHistory") : t("model.byAge")}
              subtitle={`logMAE: ${t("model.lowerBetter")}`}
              icon={<Layers className="h-4 w-4" />}
              actions={
                <Tabs value={breakdown} onValueChange={(v) => setBreakdown(v as typeof breakdown)} className="max-w-full">
                  <TabsList>
                    <TabsTrigger value="group" className="h-7 px-2.5 text-[12px]">{t("model.byGroup")}</TabsTrigger>
                    <TabsTrigger value="type" className="h-7 px-2.5 text-[12px]">{t("model.byType")}</TabsTrigger>
                    <TabsTrigger value="age" className="h-7 px-2.5 text-[12px]">{t("model.byAge")}</TabsTrigger>
                    {historyRows.length > 0 && (
                      <TabsTrigger value="history" className="h-7 px-2.5 text-[12px]">{t("model.byHistory")}</TabsTrigger>
                    )}
                  </TabsList>
                </Tabs>
              }
            />
            <CardBody>
              <Breakdown rows={breakdownRows} keyName={breakdown === "age" ? "segment" : breakdown} />
            </CardBody>
          </Card>
    <Card>
              <CardHeader title={t("model.limitations")} icon={<AlertCircle className="h-4 w-4" />} actions={<ApiTextNote />} />
              <CardBody>
                {notes.length ? (
                  <ul className="space-y-2.5">
                    {notes.map((n, i) => (
                      <li key={i} className="flex gap-2.5 text-[13.5px] leading-5 text-ink-soft">
                        <span className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                        {n}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState compact />
                )}
              </CardBody>
            </Card>
        </TabsContent>

        <TabsContent value="compare" className="space-y-4">
    <Card>
            <CardHeader
              title={t("model.comparison")}
              subtitle={t("model.comparisonSubtitle")}
              icon={<BarChart3 className="h-4 w-4" />}
              actions={
                <>
                  {metricTabs}
                  {models.length > 0 && (
                    <ChartExpand title={t("model.comparison")} subtitle={t("model.comparisonSubtitle")} option={metricOpt} toolbar={metricTabs} />
                  )}
                </>
              }
            />
            <CardBody className="grid grid-cols-1 gap-4 2xl:grid-cols-[1fr_1.3fr]">
              {models.length ? <EChart option={metricOpt} height={Math.max(220, models.length * 34)} /> : <EmptyState compact />}
              <div className="overflow-hidden rounded-lg border border-line">
                <Table>
                  <THead>
                    <tr>
                      <TH>{t("model.name")}</TH>
                      <TH className="text-right">logMAE</TH>
                      <TH className="text-right">{t("model.ratio")}</TH>
                      <TH className="text-right">WAPE</TH>
                      <TH className="text-right">±30%</TH>
                      <TH className="text-right">{t("model.predActual")}</TH>
                      <TH className="text-right">{t("model.nPairs")}</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {models.map((m) => (
                      <TR key={m.name} className={m.name === selected ? "bg-forecast-soft/60 hover:bg-forecast-soft" : ""}>
                        <TD>
                          <Tooltip content={m.description}>
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              {m.name === selected && <CheckCircle2 className="h-3.5 w-3.5 text-forecast" aria-hidden />}
                              {dlModel(m.name, m.label)}
                            </span>
                          </Tooltip>
                        </TD>
                        {(["logmae", "ratio_x", "wape", "within30", "pred_actual"] as MetricKey[]).map((k) => (
                          <TD key={k} className="text-right tabular-nums">
                            {fmtMetric(k, (m as unknown as Record<string, unknown>)[k])}
                          </TD>
                        ))}
                        <TD className="text-right tabular-nums text-ink-muted">{fmtNumber(m.n)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            </CardBody>
          </Card>
        </TabsContent>

        <TabsContent value="explain" className="grid grid-cols-1 gap-4 xl:grid-cols-2">
    <Card>
              <CardHeader title={t("model.featureImportance")} subtitle={lgbmPart ? `${t("model.featureSubtitle")} · ${t("model.lgbmPartNote")}` : t("model.featureSubtitle")} />
              <CardBody>{features.length ? <FeatureBars features={features} /> : <EmptyState compact />}</CardBody>
            </Card>
    <Card>
              <CardHeader title={t("model.selectionBias")} subtitle={t("product.biasText")} />
              <CardBody>{report.selection_bias && Object.keys(report.selection_bias).length ? <GenericView data={report.selection_bias} /> : <EmptyState compact />}</CardBody>
            </Card>
        </TabsContent>

        <TabsContent value="errors" className="space-y-4">
    <Card className="overflow-hidden">
            <CardHeader title={t("model.largestErrors")} icon={<ListOrdered className="h-4 w-4" />} actions={<><HelpTip term="oof" /><ApiTextNote /></>} className="pb-4" />
            {largest.length ? (
              <Table>
                <THead>
                  <tr>
                    <TH>{t("common.outlet")}</TH>
                    <TH>{t("common.product")}</TH>
                    <TH className="text-right">{t("model.actual")}</TH>
                    <TH className="text-right">{t("model.pred")}</TH>
                    <TH className="text-right">{t("model.absLogErr")}</TH>
                    <TH className="hidden md:table-cell">{t("model.comment")}</TH>
                  </tr>
                </THead>
                <TBody>
                  {largest.map((e, i) => (
                    <TR key={i}>
                      <TD>
                        <Link className="link" to={`/outlets/${encodeURIComponent(e.outlet_id)}`}>
                          {e.outlet_id}
                        </Link>
                        <div className="text-[11.5px] text-ink-muted">{dlType(e.type)}</div>
                      </TD>
                      <TD>
                        <Link className="font-medium text-ink hover:text-primary-strong" to={`/forecast?outlet_id=${encodeURIComponent(e.outlet_id)}&sku_id=${encodeURIComponent(e.sku_id)}`}>
                          {e.sku_name || e.sku_id}
                        </Link>
                      </TD>
                      <TD className="text-right tabular-nums">{fmtQty(e.actual)}</TD>
                      <TD className="text-right font-medium tabular-nums text-forecast-strong">{fmtQty(e.pred)}</TD>
                      <TD className="text-right font-semibold tabular-nums text-danger-strong">{fmtRatio(e.abs_log_err)}</TD>
                      <TD className="hidden max-w-[380px] text-[12.5px] text-ink-soft md:table-cell">{e.comment || "—"}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : (
              <EmptyState compact />
            )}
          </Card>
        </TabsContent>

        <TabsContent value="data" className="space-y-4">
    <Card>
              <CardHeader title={t("model.dataQuality")} icon={<Database className="h-4 w-4" />} />
              <CardBody>{report.data_quality && Object.keys(report.data_quality).length ? <GenericView data={report.data_quality} /> : <EmptyState compact />}</CardBody>
            </Card>
        </TabsContent>

        <TabsContent value="checks" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card>
                <CardHeader
                  title={t("model.calibration")}
                  subtitle={brier !== null && brierConst !== null ? `${t("model.calibrationSubtitle")} · ${t("model.brier", { model: fmtRatio(brier, 3), constant: fmtRatio(brierConst, 3) })}` : t("model.calibrationSubtitle")}
                />
                <CardBody>{calib.length ? <EChart option={calibOpt} height={260} /> : <EmptyState compact />}</CardBody>
              </Card>
      <Card>
                <CardHeader title={t("model.segmentation")} subtitle={typeof report.segmentation?.chosen_k === "number" ? t("model.chosenK", { k: report.segmentation.chosen_k }) : undefined} />
                <CardBody>
                  {kcomp.length && segKeys.length ? <EChart option={segOpt} height={220} /> : <EmptyState compact />}
                  {Object.keys(segExtras).length > 0 && (
                    <div className="mt-3">
                      <GenericView data={segExtras} depth={1} />
                    </div>
                  )}
                  {stability && Object.keys(stability).length > 0 && (
                    <div className="mt-3">
                      <div className="mb-2 text-[12.5px] font-semibold text-ink">{t("model.stability")}</div>
                      <GenericView data={stability} depth={1} />
                    </div>
                  )}
                </CardBody>
              </Card>
          </div>
          {Object.keys(extras).length > 0 && (
      <Card>
                <CardHeader title={t("model.extra")} />
                <CardBody>
                  <GenericView data={extras} />
                </CardBody>
              </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
