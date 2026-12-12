import type { DeepPartial } from "./types";
import type { Messages } from "./ru";

/** English stub — missing keys fall back to Russian. */
export const en: DeepPartial<Messages> = {
  common: { loading: "Loading…", error: "Failed to load data", retry: "Retry", search: "Search", shipmentsFootnote: "Shipments to outlet ≠ shelf sales" },
  kind: { historical: "actual", forecast: "forecast", scenario: "scenario" },
  risk: { low: "Low", medium: "Medium", high: "High" },
  nav: {
    sectionMain: "Analytics", sectionAction: "Actions", sectionQuality: "Control",
    overview: "Overview", outlets: "Outlets", products: "Products", forecast: "Forecast lab",
    recommendations: "Recommendations", simulator: "What-if simulator", risk: "Risk management",
    model: "Model intelligence", supervisors: "Supervisors", collapse: "Collapse", expand: "Expand", language: "Language",
  },
  topbar: { searchPlaceholder: "Find outlet by ID…", provenance: "Data: Dec 2025 – Nov 2026 · forecast: Jan–Feb 2027" },
};
