import { brand } from "@/config/brand";

const c = brand.colors;

export const chartColors = {
  ink: c.ink,
  muted: c.inkMuted,
  faint: c.inkFaint,
  line: c.line,
  historical: c.ink,
  historicalLight: "#94A3B8",
  forecast: c.primary,
  forecastSoft: c.primarySoft,
  secondary: c.secondary,
  scenario: c.scenario,
  low: c.riskLow,
  medium: c.riskMedium,
  high: c.riskHigh,
  palette: [...brand.chartPalette],
};

export const FONT = '"Inter Variable", Inter, system-ui, -apple-system, "Segoe UI", sans-serif';

export const baseTooltip = {
  trigger: "axis" as const,
  backgroundColor: "#FFFFFF",
  borderColor: c.line,
  borderWidth: 1,
  padding: [8, 10],
  textStyle: { color: c.ink, fontSize: 12, fontFamily: FONT },
  extraCssText: "box-shadow:0 8px 24px rgba(11,27,51,.12);border-radius:8px;",
  axisPointer: { type: "line" as const, lineStyle: { color: c.lineStrong } },
};

export const axisCommon = {
  axisLine: { lineStyle: { color: c.lineStrong } },
  axisTick: { show: false },
  axisLabel: { color: c.inkMuted, fontSize: 11, fontFamily: FONT },
  splitLine: { lineStyle: { color: c.line, type: "dashed" as const } },
};

export const legendCommon = {
  icon: "roundRect",
  itemWidth: 10,
  itemHeight: 10,
  textStyle: { color: c.inkSoft, fontSize: 12, fontFamily: FONT },
};

/** Stable color per product group name, from the brand palette. */
const GROUPS = ["Импульс", "Шоколад плиточный", "Напитки и энергетики", "Снеки", "Корма для животных"];
export function groupColor(group: string, fallbackIndex = 0): string {
  const i = GROUPS.indexOf(group);
  const p = brand.chartPalette;
  return p[(i >= 0 ? i : fallbackIndex + GROUPS.length) % p.length];
}
export const seriesColor = (i: number) => brand.chartPalette[i % brand.chartPalette.length];
