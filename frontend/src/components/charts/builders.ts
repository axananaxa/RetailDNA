import type { EChartsOption } from "echarts";
import { axisCommon, axisName, baseTooltip, chartColors, legendCommon, FONT } from "./theme";
import { fmtCompact, fmtMoney, fmtMonth, fmtNumber, fmtPcs, fmtPct } from "@/utils/format";

type TooltipParam = { axisValue?: string; marker?: string; seriesName?: string; value?: unknown; name?: string; percent?: number; data?: unknown; color?: string };

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] as string);

export const tipHead = (s: string) => `<div style="font-weight:600;margin-bottom:6px;color:${chartColors.ink}">${esc(s)}</div>`;
export const tipRow = (marker: string, name: string, val: string) =>
  `<div style="display:flex;justify-content:space-between;gap:20px;align-items:center;line-height:20px"><span style="color:${chartColors.soft}">${marker}${esc(name)}</span><b style="font-variant-numeric:tabular-nums;color:${chartColors.ink}">${esc(val)}</b></div>`;
const row = (p: TooltipParam, val: string) => tipRow(p.marker ?? "", p.seriesName ?? "", val);

/**
 * Single-metric monthly trend: amber line with a light area (history).
 * The value axis always starts at 0 so differences are not exaggerated.
 */
export function trendOption(
  months: string[],
  values: (number | null)[],
  opts: { name: string; format: (v: number) => string; axisFormat?: (v: number) => string; unit?: string; color?: string },
): EChartsOption {
  const color = opts.color ?? chartColors.history;
  return {
    grid: { left: 4, right: 24, top: opts.unit ? 28 : 12, bottom: 4, containLabel: true }, // right: room for the last month label (boundaryGap: false)
    tooltip: {
      ...baseTooltip,
      formatter: (ps: unknown) => {
        const arr = ps as TooltipParam[];
        return tipHead(fmtMonth(arr[0]?.axisValue, "full")) + arr.map((p) => row(p, opts.format(p.value as number))).join("");
      },
    },
    xAxis: {
      type: "category",
      data: months,
      boundaryGap: false,
      ...axisCommon,
      splitLine: { show: false },
      axisLabel: { ...axisCommon.axisLabel, formatter: (v: string) => fmtMonth(v), margin: 12 },
    },
    yAxis: {
      type: "value",
      min: 0,
      ...axisCommon,
      ...(opts.unit ? axisName(opts.unit) : {}),
      axisLine: { show: false },
      axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => (opts.axisFormat ?? fmtCompact)(v) },
    },
    series: [
      {
        name: opts.name,
        type: "line",
        data: values,
        smooth: 0.25,
        symbol: "circle",
        symbolSize: 6,
        showSymbol: true,
        lineStyle: { width: 2.5, color },
        itemStyle: { color, borderColor: "#fff", borderWidth: 1.5 },
        areaStyle: {
          color: {
            type: "linear",
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: `${color}2E` },
              { offset: 1, color: `${color}00` },
            ],
          },
        },
        emphasis: { focus: "series", scale: 1.4 },
      },
    ],
  };
}

/** Monthly bars (amount) + line (units) on dual axes. Kept for compatibility. */
export function monthlyAmountUnitsOption(
  months: string[],
  amount: (number | null)[],
  units: (number | null)[],
  opts: { amountLabel: string; unitsLabel: string; barColor?: string; lineColor?: string },
): EChartsOption {
  return {
    grid: { left: 4, right: 4, top: 36, bottom: 4, containLabel: true },
    legend: { ...legendCommon, top: 0, left: 0 },
    tooltip: {
      ...baseTooltip,
      formatter: (ps: unknown) => {
        const arr = ps as TooltipParam[];
        return (
          tipHead(fmtMonth(arr[0]?.axisValue, "full")) +
          arr.map((p) => row(p, p.seriesName === opts.amountLabel ? fmtMoney(p.value as number) : fmtPcs(p.value as number))).join("")
        );
      },
    },
    xAxis: { type: "category", data: months, ...axisCommon, splitLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, formatter: (v: string) => fmtMonth(v) } },
    yAxis: [
      { type: "value", min: 0, ...axisCommon, axisLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => fmtCompact(v) } },
      { type: "value", min: 0, ...axisCommon, axisLine: { show: false }, splitLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => fmtCompact(v) } },
    ],
    series: [
      {
        name: opts.amountLabel,
        type: "bar",
        data: amount,
        barMaxWidth: 24,
        itemStyle: { color: opts.barColor ?? chartColors.history, borderRadius: [4, 4, 0, 0] },
      },
      {
        name: opts.unitsLabel,
        type: "line",
        yAxisIndex: 1,
        data: units,
        smooth: 0.3,
        symbol: "circle",
        symbolSize: 5,
        lineStyle: { width: 2, color: opts.lineColor ?? chartColors.secondary },
        itemStyle: { color: opts.lineColor ?? chartColors.secondary },
      },
    ],
  };
}

/** Donut — only for a handful of parts of a whole. */
export function donutOption(data: { name: string; value: number; color?: string }[], centerLabel?: string): EChartsOption {
  return {
    tooltip: {
      ...baseTooltip,
      trigger: "item",
      formatter: (p: unknown) => {
        const q = p as TooltipParam;
        return tipHead(q.name ?? "") + tipRow(q.marker ?? "", fmtNumber(q.percent, 1) + " %", fmtMoney(q.value as number));
      },
    },
    title: centerLabel
      ? { text: centerLabel, left: "center", top: "center", textStyle: { fontSize: 13, fontWeight: 600, color: chartColors.ink, fontFamily: FONT } }
      : undefined,
    series: [
      {
        type: "pie",
        radius: ["58%", "80%"],
        avoidLabelOverlap: true,
        padAngle: 1.5,
        itemStyle: { borderRadius: 3, borderColor: "#fff", borderWidth: 1 },
        label: { show: false },
        data: data.map((d) => ({ name: d.name, value: d.value, itemStyle: d.color ? { color: d.color } : undefined })),
      },
    ],
  };
}

/** Horizontal bars, categories on Y (used for comparisons between categories). */
export function hBarOption(
  categories: string[],
  series: { name: string; data: (number | null)[]; color: string; format?: (v: number) => string }[],
  opts: { valueFormat?: (v: number) => string; legend?: boolean; stack?: boolean; labelWidth?: number; showValues?: boolean; unit?: string } = {},
): EChartsOption {
  const vf = opts.valueFormat ?? ((v: number) => fmtCompact(v));
  return {
    grid: { left: 4, right: opts.showValues ? 64 : 20, top: opts.legend ? 32 : 6, bottom: opts.unit ? 22 : 4, containLabel: true },
    legend: opts.legend ? { ...legendCommon, top: 0, left: 0 } : undefined,
    tooltip: {
      ...baseTooltip,
      axisPointer: { type: "shadow", shadowStyle: { color: "rgba(28,36,48,0.04)" } },
      formatter: (ps: unknown) => {
        const arr = ps as TooltipParam[];
        return tipHead(arr[0]?.name ?? "") + arr.map((p, i) => row(p, (series[i]?.format ?? vf)(p.value as number))).join("");
      },
    },
    xAxis: {
      type: "value",
      min: 0,
      ...axisCommon,
      axisLine: { show: false },
      axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => vf(v) },
      ...(opts.unit ? { name: opts.unit, nameLocation: "end" as const, nameGap: 6, nameTextStyle: { color: chartColors.muted, fontSize: 11, verticalAlign: "top" as const, padding: [14, 0, 0, 0] } } : {}),
    },
    yAxis: {
      type: "category",
      data: categories,
      inverse: true,
      ...axisCommon,
      axisLine: { show: false },
      splitLine: { show: false },
      axisLabel: { ...axisCommon.axisLabel, color: chartColors.soft, fontSize: 12, width: opts.labelWidth ?? 150, overflow: "truncate" },
    },
    series: series.map((s) => ({
      name: s.name,
      type: "bar",
      data: s.data,
      stack: opts.stack ? "total" : undefined,
      barMaxWidth: 16,
      barGap: "35%",
      itemStyle: { color: s.color, borderRadius: opts.stack ? 0 : [0, 4, 4, 0] },
      label: opts.showValues
        ? { show: true, position: "right", color: chartColors.soft, fontSize: 11, fontFamily: FONT, formatter: (p: unknown) => (s.format ?? vf)((p as { value: number }).value) }
        : undefined,
    })),
  };
}

/** Vertical grouped bars. */
export function vBarOption(
  categories: string[],
  series: { name: string; data: (number | null)[]; color: string }[],
  opts: { valueFormat?: (v: number) => string; legend?: boolean; categoryFormat?: (v: string) => string; markLine?: number } = {},
): EChartsOption {
  const vf = opts.valueFormat ?? ((v: number) => fmtCompact(v));
  return {
    grid: { left: 4, right: 8, top: opts.legend ? 36 : 10, bottom: 4, containLabel: true },
    legend: opts.legend ? { ...legendCommon, top: 0, left: 0 } : undefined,
    tooltip: {
      ...baseTooltip,
      axisPointer: { type: "shadow", shadowStyle: { color: "rgba(28,36,48,0.04)" } },
      formatter: (ps: unknown) => {
        const arr = ps as TooltipParam[];
        const head = opts.categoryFormat ? opts.categoryFormat(String(arr[0]?.axisValue ?? "")) : String(arr[0]?.axisValue ?? "");
        return tipHead(head) + arr.map((p) => row(p, vf(p.value as number))).join("");
      },
    },
    xAxis: {
      type: "category",
      data: categories,
      ...axisCommon,
      splitLine: { show: false },
      axisLabel: { ...axisCommon.axisLabel, interval: 0, hideOverlap: true, formatter: opts.categoryFormat ? (v: string) => opts.categoryFormat!(v) : undefined },
    },
    yAxis: { type: "value", min: 0, ...axisCommon, axisLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => vf(v) } },
    series: series.map((s, i) => ({
      name: s.name,
      type: "bar",
      data: s.data,
      barMaxWidth: 26,
      barGap: "20%",
      itemStyle: { color: s.color, borderRadius: [4, 4, 0, 0] },
      markLine:
        i === 0 && typeof opts.markLine === "number"
          ? { symbol: "none", silent: true, lineStyle: { color: chartColors.high, type: "dashed" }, label: { show: false }, data: [{ yAxis: opts.markLine }] }
          : undefined,
    })),
  };
}

export const pctFormat = (v: number) => fmtPct(v, 0);
