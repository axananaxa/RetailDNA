import type { EChartsOption } from "echarts";
import { axisCommon, baseTooltip, chartColors, legendCommon, FONT } from "./theme";
import { fmtCompact, fmtMoney, fmtMonth, fmtNumber, fmtPct, fmtQty } from "@/utils/format";

type TooltipParam = { axisValue?: string; marker?: string; seriesName?: string; value?: unknown; name?: string; percent?: number; data?: unknown };

const row = (p: TooltipParam, val: string) =>
  `<div style="display:flex;justify-content:space-between;gap:16px;align-items:center"><span>${p.marker ?? ""}${p.seriesName ?? ""}</span><b style="font-variant-numeric:tabular-nums">${val}</b></div>`;

/** Monthly bars (amount) + line (units) on dual axes. */
export function monthlyAmountUnitsOption(
  months: string[],
  amount: (number | null)[],
  units: (number | null)[],
  opts: { amountLabel: string; unitsLabel: string; barColor?: string; lineColor?: string },
): EChartsOption {
  return {
    grid: { left: 8, right: 8, top: 36, bottom: 4, containLabel: true },
    legend: { ...legendCommon, top: 0, left: 0 },
    tooltip: {
      ...baseTooltip,
      formatter: (ps: unknown) => {
        const arr = ps as TooltipParam[];
        const head = `<div style="font-weight:600;margin-bottom:4px">${fmtMonth(arr[0]?.axisValue, "full")}</div>`;
        return (
          head +
          arr
            .map((p) => row(p, p.seriesName === opts.amountLabel ? fmtMoney(p.value as number) : `${fmtQty(p.value as number)} шт`))
            .join("")
        );
      },
    },
    xAxis: { type: "category", data: months, ...axisCommon, splitLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, formatter: (v: string) => fmtMonth(v) } },
    yAxis: [
      { type: "value", ...axisCommon, axisLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => fmtCompact(v) } },
      { type: "value", ...axisCommon, axisLine: { show: false }, splitLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => fmtCompact(v) } },
    ],
    series: [
      {
        name: opts.amountLabel,
        type: "bar",
        data: amount,
        barMaxWidth: 28,
        itemStyle: { color: opts.barColor ?? chartColors.historical, borderRadius: [4, 4, 0, 0] },
        emphasis: { itemStyle: { color: chartColors.forecast } },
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

/** Donut with labels outside. */
export function donutOption(data: { name: string; value: number; color?: string }[], centerLabel?: string): EChartsOption {
  return {
    tooltip: {
      ...baseTooltip,
      trigger: "item",
      formatter: (p: unknown) => {
        const q = p as TooltipParam;
        return `${q.marker}${q.name}<br/><b>${fmtMoney(q.value as number)}</b> · ${fmtNumber(q.percent, 1)}%`;
      },
    },
    title: centerLabel
      ? { text: centerLabel, left: "center", top: "center", textStyle: { fontSize: 13, fontWeight: 600, color: chartColors.ink, fontFamily: FONT } }
      : undefined,
    series: [
      {
        type: "pie",
        radius: ["52%", "76%"],
        avoidLabelOverlap: true,
        padAngle: 1.5,
        itemStyle: { borderRadius: 4, borderColor: "#fff", borderWidth: 1 },
        label: { show: false },
        data: data.map((d) => ({ name: d.name, value: d.value, itemStyle: d.color ? { color: d.color } : undefined })),
      },
    ],
  };
}

/** Horizontal bars, categories on Y. */
export function hBarOption(
  categories: string[],
  series: { name: string; data: (number | null)[]; color: string; format?: (v: number) => string }[],
  opts: { valueFormat?: (v: number) => string; legend?: boolean; stack?: boolean; labelWidth?: number } = {},
): EChartsOption {
  const vf = opts.valueFormat ?? ((v: number) => fmtCompact(v));
  return {
    grid: { left: 4, right: 24, top: opts.legend ? 30 : 4, bottom: 4, containLabel: true },
    legend: opts.legend ? { ...legendCommon, top: 0, left: 0 } : undefined,
    tooltip: {
      ...baseTooltip,
      axisPointer: { type: "shadow", shadowStyle: { color: "rgba(11,27,51,0.04)" } },
      formatter: (ps: unknown) => {
        const arr = ps as TooltipParam[];
        return (
          `<div style="font-weight:600;margin-bottom:4px">${arr[0]?.name ?? ""}</div>` +
          arr.map((p, i) => row(p, (series[i]?.format ?? vf)(p.value as number))).join("")
        );
      },
    },
    xAxis: { type: "value", ...axisCommon, axisLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => vf(v) } },
    yAxis: {
      type: "category",
      data: categories,
      inverse: true,
      ...axisCommon,
      splitLine: { show: false },
      axisLabel: { ...axisCommon.axisLabel, color: chartColors.ink, width: opts.labelWidth ?? 150, overflow: "truncate" },
    },
    series: series.map((s) => ({
      name: s.name,
      type: "bar",
      data: s.data,
      stack: opts.stack ? "total" : undefined,
      barMaxWidth: 14,
      barGap: "30%",
      itemStyle: { color: s.color, borderRadius: opts.stack ? 0 : [0, 3, 3, 0] },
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
    grid: { left: 4, right: 8, top: opts.legend ? 34 : 10, bottom: 4, containLabel: true },
    legend: opts.legend ? { ...legendCommon, top: 0, left: 0 } : undefined,
    tooltip: {
      ...baseTooltip,
      axisPointer: { type: "shadow", shadowStyle: { color: "rgba(11,27,51,0.04)" } },
      formatter: (ps: unknown) => {
        const arr = ps as TooltipParam[];
        const head = opts.categoryFormat ? opts.categoryFormat(String(arr[0]?.axisValue ?? "")) : arr[0]?.axisValue ?? "";
        return `<div style="font-weight:600;margin-bottom:4px">${head}</div>` + arr.map((p) => row(p, vf(p.value as number))).join("");
      },
    },
    xAxis: {
      type: "category",
      data: categories,
      ...axisCommon,
      splitLine: { show: false },
      axisLabel: { ...axisCommon.axisLabel, interval: 0, hideOverlap: true, formatter: opts.categoryFormat ? (v: string) => opts.categoryFormat!(v) : undefined },
    },
    yAxis: { type: "value", ...axisCommon, axisLine: { show: false }, axisLabel: { ...axisCommon.axisLabel, formatter: (v: number) => vf(v) } },
    series: series.map((s, i) => ({
      name: s.name,
      type: "bar",
      data: s.data,
      barMaxWidth: 26,
      barGap: "20%",
      itemStyle: { color: s.color, borderRadius: [3, 3, 0, 0] },
      markLine:
        i === 0 && typeof opts.markLine === "number"
          ? { symbol: "none", silent: true, lineStyle: { color: chartColors.high, type: "dashed" }, label: { show: false }, data: [{ yAxis: opts.markLine }] }
          : undefined,
    })),
  };
}

export const pctFormat = (v: number) => fmtPct(v, 0);
