import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import type { EChartsOption } from "echarts";
import { BrainCircuit, CheckCircle2, AlertCircle } from "lucide-react";
import { useModel } from "@/hooks/queries";
import { useT } from "@/i18n";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState } from "@/components/States";
import { PageSkeleton } from "@/components/layout/PageSkeleton";
import { EChart } from "@/components/charts/EChart";
import { hBarOption, vBarOption } from "@/components/charts/builders";
import { axisCommon, baseTooltip, chartColors, legendCommon } from "@/components/charts/theme";
import { GenericView, useKeyLabel } from "@/features/model/GenericView";
import { fmtNumber, fmtPct, fmtQty, fmtRatio } from "@/utils/format";
import { arr, num } from "@/utils/data";
import { cn } from "@/utils/cn";
import type { ModelBreakdown, ModelEntry, ModelLargestError, ModelReport } from "@/types/api";

type MetricKey = "logmae" | "ratio_x" | "wape" | "within30" | "pred_actual";
const METRICS: { key: MetricKey; label: string; pct?: boolean; lowerBetter?: boolean }[] = [
  { key: "logmae", label: "logMAE", lowerBetter: true },
  { key: "ratio_x", label: "×", lowerBetter: true },
  { key: "wape", label: "WAPE", pct: true, lowerBetter: true },
  { key: "within30", label: "±30%", pct: true },
  { key: "pred_actual", label: "Прогноз/факт" },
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
              {f.label || f.feature}
            </span>
            <span className="shrink-0 tabular-nums text-ink-muted">{fmtPct(f.importance, 1)}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
            <motion.div
              className="h-full rounded-full bg-secondary"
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
    return String(v ?? "—");
  };
  const option = useMemo(
    () =>
      vBarOption(
        rows.map(label),
        [
          { name: t("model.modelSeries"), data: rows.map((r) => num(r.model?.logmae)), color: chartColors.forecast },
          { name: t("model.baselineSeries"), data: rows.map((r) => num(r.baseline?.logmae)), color: chartColors.historicalLight },
        ],
        { legend: true, valueFormat: (v) => fmtRatio(v) },
      ),
    [rows, t], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (!rows.length) return <EmptyState compact />;
  return (
    <div className="grid gap-4 2xl:grid-cols-[1fr_1.1fr]">
      <EChart option={option} height={260} />
      <div className="overflow-hidden rounded-lg border border-line">
        <Table>
          <THead>
            <tr>
              <TH>{keyName === "group" ? t("common.group") : keyName === "type" ? t("common.type") : keyName === "history" ? t("model.byHistory") : t("model.byAge")}</TH>
              <TH className="text-right">n</TH>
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
                  <TD className={cn("text-right tabular-nums font-medium", better ? "text-primary-strong" : "text-risk-high")}>{fmtMetric("logmae", r.model?.logmae)}</TD>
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

export default function ModelPage() {
  const t = useT();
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
      models.map((x) => x.label || x.name),
      [{ name: m.label, data: models.map((x) => num((x as unknown as Record<string, unknown>)[metric])), color: chartColors.historicalLight, format: (v) => fmtMetric(metric, v) }],
      { valueFormat: (v) => fmtMetric(metric, v), labelWidth: 210 },
    );
    (opt.series as { data: unknown[] }[])[0].data = models.map((x) => ({
      value: num((x as unknown as Record<string, unknown>)[metric]),
      itemStyle: { color: x.name === selected ? chartColors.forecast : x.name === "baseline" ? chartColors.historical : chartColors.historicalLight },
    }));
    return opt;
  }, [models, metric, selected]);

  const segOpt = useMemo<EChartsOption>(() => {
    const keys = Array.from(new Set(kcomp.flatMap((r) => Object.keys(r).filter((k) => k !== "k" && typeof (r as Record<string, unknown>)[k] === "number"))));
    const chosen = report?.segmentation?.chosen_k;
    return {
      grid: { left: 4, right: 12, top: 34, bottom: 4, containLabel: true },
      legend: { ...legendCommon, top: 0, left: 0 },
      tooltip: { ...baseTooltip },
      xAxis: { type: "category", data: kcomp.map((r) => `k=${r.k}`), ...axisCommon, splitLine: { show: false } },
      yAxis: keys.map((_, i) => ({ type: "value" as const, ...axisCommon, axisLine: { show: false }, splitLine: i ? { show: false } : axisCommon.splitLine, scale: true })).slice(0, 2),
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
  }, [kcomp, report?.segmentation?.chosen_k]); // eslint-disable-line react-hooks/exhaustive-deps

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
        { name: t("model.observed"), type: "bar", data: calib.map((c) => c.observed), barMaxWidth: 30, itemStyle: { color: chartColors.forecast, borderRadius: [3, 3, 0, 0] } },
        {
          name: t("model.predicted"),
          type: "line",
          data: calib.map((c) => c.predicted),
          symbolSize: 6,
          lineStyle: { color: chartColors.ink, type: "dashed", width: 1.5 },
          itemStyle: { color: chartColors.ink },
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
    <div className="space-y-4">
      <PageHeader
        title={t("model.title")}
        subtitle={t("model.subtitle")}
        badges={
          selected ? (
            <Badge tone="primary">
              <BrainCircuit className="h-3 w-3" /> {t("model.selected")}: {sel?.label || selected}
            </Badge>
          ) : undefined
        }
      />

      {sel && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {METRICS.map((m) => {
            const v = num((sel as unknown as Record<string, unknown>)[m.key]);
            const b = base ? num((base as unknown as Record<string, unknown>)[m.key]) : null;
            const better = v !== null && b !== null ? (m.lowerBetter ? v < b : m.key === "pred_actual" ? Math.abs(1 - v) < Math.abs(1 - b) : v > b) : null;
            return (
              <Card key={m.key} className="px-4 py-3">
                <div className="text-[12px] text-ink-muted">{m.key === "within30" ? t("model.within30") : m.key === "ratio_x" ? t("model.ratio") : m.key === "pred_actual" ? t("model.predActual") : m.label}</div>
                <div className="mt-1 text-[22px] font-semibold tabular-nums text-ink">{fmtMetric(m.key, v)}</div>
                {b !== null && (
                  <div className={cn("text-[12px] tabular-nums", better ? "text-primary-strong" : better === false ? "text-risk-high" : "text-ink-muted")}>
                    {t("model.baselineSeries")}: {fmtMetric(m.key, b)}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardHeader
          title={t("model.comparison")}
          subtitle={t("model.comparisonSubtitle")}
          actions={
            <Tabs value={metric} onValueChange={(v) => setMetric(v as MetricKey)}>
              <TabsList>
                {METRICS.map((m) => (
                  <TabsTrigger key={m.key} value={m.key} className="h-7 px-2.5 text-[12px]">
                    {m.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          }
        />
        <CardBody className="grid gap-4 2xl:grid-cols-[1fr_1.3fr]">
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
                  <TH className="text-right">n</TH>
                </tr>
              </THead>
              <TBody>
                {models.map((m) => (
                  <TR key={m.name} className={m.name === selected ? "bg-primary-soft/50" : ""}>
                    <TD>
                      <Tooltip content={m.description}>
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          {m.name === selected && <CheckCircle2 className="h-3.5 w-3.5 text-primary" />}
                          {m.label || m.name}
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

      <Card>
        <CardHeader
          title={breakdown === "group" ? t("model.byGroup") : breakdown === "type" ? t("model.byType") : breakdown === "history" ? t("model.byHistory") : t("model.byAge")}
          subtitle={`logMAE: ${t("model.lowerBetter")}`}
          actions={
            <Tabs value={breakdown} onValueChange={(v) => setBreakdown(v as typeof breakdown)}>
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

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("model.featureImportance")} />
          <CardBody>{features.length ? <FeatureBars features={features} /> : <EmptyState compact />}</CardBody>
        </Card>
        <Card>
          <CardHeader
            title={t("model.calibration")}
            subtitle={brier !== null && brierConst !== null ? `${t("model.calibrationSubtitle")} · ${t("model.brier", { model: fmtRatio(brier, 3), constant: fmtRatio(brierConst, 3) })}` : t("model.calibrationSubtitle")}
          />
          <CardBody>{calib.length ? <EChart option={calibOpt} height={260} /> : <EmptyState compact />}</CardBody>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("model.segmentation")} subtitle={typeof report.segmentation?.chosen_k === "number" ? t("model.chosenK", { k: report.segmentation.chosen_k }) : undefined} />
          <CardBody>
            {kcomp.length ? <EChart option={segOpt} height={220} /> : <EmptyState compact />}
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
        <Card>
          <CardHeader title={t("model.selectionBias")} subtitle={t("product.biasText")} />
          <CardBody>{report.selection_bias && Object.keys(report.selection_bias).length ? <GenericView data={report.selection_bias} /> : <EmptyState compact />}</CardBody>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title={t("model.largestErrors")} className="pb-3" />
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
                    <div className="text-[11.5px] text-ink-muted">{e.type}</div>
                  </TD>
                  <TD>
                    <Link className="font-medium text-ink hover:text-primary" to={`/forecast?outlet_id=${encodeURIComponent(e.outlet_id)}&sku_id=${encodeURIComponent(e.sku_id)}`}>
                      {e.sku_name || e.sku_id}
                    </Link>
                  </TD>
                  <TD className="text-right tabular-nums">{fmtQty(e.actual)}</TD>
                  <TD className="text-right tabular-nums text-primary-strong">{fmtQty(e.pred)}</TD>
                  <TD className="text-right tabular-nums font-medium text-risk-high">{fmtRatio(e.abs_log_err)}</TD>
                  <TD className="hidden max-w-[380px] text-[12.5px] text-ink-soft md:table-cell">{e.comment || "—"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState compact />
        )}
      </Card>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title={t("model.dataQuality")} />
          <CardBody>{report.data_quality && Object.keys(report.data_quality).length ? <GenericView data={report.data_quality} /> : <EmptyState compact />}</CardBody>
        </Card>
        <Card>
          <CardHeader title={t("model.notes")} />
          <CardBody>
            {notes.length ? (
              <ul className="space-y-2">
                {notes.map((n, i) => (
                  <li key={i} className="flex gap-2 text-[13px] text-ink-soft">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-faint" />
                    {n}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact />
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
    </div>
  );
}
