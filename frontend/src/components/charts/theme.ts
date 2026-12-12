import { brand } from "@/config/brand";

const c = brand.colors;
const ch = brand.chart;

/**
 * Chart color roles (see brand.chart):
 *  history  — amber, the primary/actual series
 *  forecast — blue, model forecasts (dashed lines, bands)
 *  baseline — gray, baseline models / peers / secondary data
 *  low/medium/high — semantic risk (never decorative)
 */
export const chartColors = {
  ink: c.ink,
  soft: c.inkSoft,
  muted: c.inkMuted,
  faint: c.inkFaint,
  line: c.line,
  lineStrong: c.lineStrong,
  history: ch.history,
  historySoft: ch.historySoft,
  forecast: ch.forecast,
  forecastSoft: ch.forecastSoft,
  baseline: ch.baseline,
  mutedFill: ch.muted,
  positive: ch.positive,
  scenario: ch.scenario,
  low: ch.positive,
  medium: ch.warning,
  high: ch.risk,
  // legacy role names used across pages
  historical: ch.history,
  historicalLight: ch.muted,
  secondary: c.inkMuted,
  palette: [...brand.chartPalette],
};

export const FONT = '"Inter Variable", Inter, system-ui, -apple-system, "Segoe UI", sans-serif';

export const baseTooltip = {
  trigger: "axis" as const,
  // Touch screens: a tap shows the tooltip (hover alone is not available).
  triggerOn: "mousemove|click" as const,
  confine: true,
  transitionDuration: 0.15,
  backgroundColor: "#FFFFFF",
  borderColor: c.line,
  borderWidth: 1,
  padding: [10, 12],
  textStyle: { color: c.ink, fontSize: 12, fontFamily: FONT },
  extraCssText: "box-shadow:0 12px 32px rgba(16,24,40,.12);border-radius:10px;",
  axisPointer: { type: "line" as const, lineStyle: { color: c.lineStrong } },
};

export const axisCommon = {
  axisLine: { lineStyle: { color: c.line } },
  axisTick: { show: false },
  axisLabel: { color: c.inkMuted, fontSize: 11, fontFamily: FONT },
  splitLine: { lineStyle: { color: "#EEF0F3" } },
};

export const legendCommon = {
  icon: "roundRect",
  itemWidth: 10,
  itemHeight: 10,
  itemGap: 16,
  textStyle: { color: c.inkSoft, fontSize: 12, fontFamily: FONT },
};

/** Axis title (units) placed above a value axis. */
export const axisName = (name: string) => ({
  name,
  nameTextStyle: { color: c.inkMuted, fontSize: 11, fontFamily: FONT, align: "left" as const, padding: [0, 0, 4, -2] },
});

/** Stable color per product group name, from the brand palette. */
export const GROUPS = ["Импульс", "Шоколад плиточный", "Напитки и энергетики", "Снеки", "Корма для животных"];
export function groupColor(group: string, fallbackIndex = 0): string {
  const i = GROUPS.indexOf(group);
  const p = brand.chartPalette;
  return p[(i >= 0 ? i : fallbackIndex + GROUPS.length) % p.length];
}
export const seriesColor = (i: number) => brand.chartPalette[i % brand.chartPalette.length];
