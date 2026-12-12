/**
 * Branding & design tokens — the single place to rename / recolor the product.
 * Design concept: "Amber Intelligence" — minimalist enterprise SaaS.
 *
 * Colors are hex; they are converted to CSS variables at startup (applyBrandTheme)
 * and consumed by Tailwind (tailwind.config.js) and by the chart palette (charts/theme.ts).
 *
 * Contrast notes (on #FFFFFF):
 *  - amber #F59E0B is a FILL color only (2.1:1) — text on it is ink (#1C2430, 8.3:1);
 *  - amber text uses primaryStrong #B45309 (5.0:1);
 *  - green text uses successStrong #15803D (5.0:1), raw #16A34A is for fills/charts;
 *  - warning text uses warningStrong #B45309, raw #D97706 is for fills/charts.
 */
export const brand = {
  productName: "RetailDNA",
  wordmark: { first: "Retail", second: "DNA" },
  shortName: "DNA",
  tagline: "ДНК торговой точки: что ставить, куда и почему",
  company: "Аналитика дистрибуции",
  colors: {
    // Neutrals
    ink: "#1C2430",
    inkSoft: "#334155",
    inkMuted: "#64748B",
    inkFaint: "#94A3B8",
    canvas: "#F7F8FA",
    surface: "#FFFFFF",
    subtle: "#F9FAFB",
    line: "#E5E7EB",
    lineStrong: "#D1D5DB",
    // Brand — amber
    primary: "#F59E0B",
    primaryHover: "#D97706",
    primaryStrong: "#B45309",
    primarySoft: "#FFF3DF",
    primarySubtle: "#FFFBEB",
    primaryFg: "#1C2430",
    // Semantic
    forecast: "#2563EB",
    forecastStrong: "#1D4ED8",
    forecastSoft: "#EFF6FF",
    success: "#16A34A",
    successStrong: "#15803D",
    successSoft: "#F0FDF4",
    warning: "#D97706",
    warningStrong: "#B45309",
    warningSoft: "#FFFBEB",
    danger: "#DC2626",
    dangerStrong: "#B91C1C",
    dangerSoft: "#FEF2F2",
    scenario: "#7C3AED",
    scenarioSoft: "#F5F3FF",
    // Provenance "historical" (fact) — amber family, like the history series in charts
    historical: "#92400E",
    historicalSoft: "#FFF3DF",
    // Legacy aliases (kept so older class names keep working)
    secondary: "#2563EB",
    secondarySoft: "#EFF6FF",
    // Risk levels — text-safe shades; charts use the raw semantic colors
    riskLow: "#15803D",
    riskLowSoft: "#F0FDF4",
    riskMedium: "#B45309",
    riskMediumSoft: "#FFFBEB",
    riskHigh: "#DC2626",
    riskHighSoft: "#FEF2F2",
  },
  /** Chart roles: amber = history/primary series, blue = forecast, green = opportunity, red = risk, gray = baseline. */
  chart: {
    history: "#F59E0B",
    historySoft: "#FCD9A0",
    forecast: "#2563EB",
    forecastSoft: "#BFD3FB",
    positive: "#16A34A",
    warning: "#D97706",
    risk: "#DC2626",
    baseline: "#94A3B8",
    muted: "#CBD5E1",
    scenario: "#7C3AED",
  },
  /** Categorical palette for product groups (calm, distinct; avoids the semantic red/green). */
  chartPalette: ["#F59E0B", "#9A6B4F", "#0EA5E9", "#8B5CF6", "#14B8A6", "#64748B", "#EC4899", "#84CC16"],
} as const;

export type BrandColors = typeof brand.colors;

const hexToRgb = (hex: string): string => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());

export function applyBrandTheme(root: HTMLElement = document.documentElement): void {
  Object.entries(brand.colors).forEach(([key, value]) => {
    root.style.setProperty(`--c-${kebab(key)}`, hexToRgb(value));
  });
  document.title = brand.productName;
}
