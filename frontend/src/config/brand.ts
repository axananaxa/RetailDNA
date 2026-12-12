/**
 * Branding — the single place to rename / recolor the product.
 * Colors are hex; they are converted to CSS variables at startup (applyBrandTheme)
 * and consumed by Tailwind (tailwind.config.js) and by the chart palette.
 */
export const brand = {
  productName: "RETAIL DNA",
  shortName: "DNA",
  tagline: "ДНК торговой точки: что ставить, куда и почему",
  company: "Дистрибуция FMCG · Казахстан",
  colors: {
    ink: "#0B1B33",
    inkSoft: "#33425B",
    inkMuted: "#64748B",
    inkFaint: "#94A3B8",
    canvas: "#F6F7F9",
    surface: "#FFFFFF",
    line: "#E6E8EC",
    lineStrong: "#D5D9E0",
    primary: "#059669",
    primaryStrong: "#047857",
    primarySoft: "#E7F6F0",
    primaryFg: "#FFFFFF",
    secondary: "#2563EB",
    secondarySoft: "#EAF1FE",
    scenario: "#7C3AED",
    scenarioSoft: "#F1EBFE",
    historical: "#334155",
    historicalSoft: "#EEF1F5",
    riskLow: "#059669",
    riskLowSoft: "#E7F6F0",
    riskMedium: "#D97706",
    riskMediumSoft: "#FEF3E2",
    riskHigh: "#E11D48",
    riskHighSoft: "#FDEBEF",
  },
  /** Categorical chart palette (product groups etc.). */
  chartPalette: ["#0F766E", "#2563EB", "#D97706", "#7C3AED", "#DB2777", "#0891B2", "#65A30D", "#64748B"],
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
