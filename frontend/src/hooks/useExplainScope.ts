import { useModel } from "./queries";

/**
 * True when the production model is an ensemble (model_report.selected starts with "ensemble").
 * In ML v1.3+ the forecast explanations (feature contributions) and feature importance are computed
 * on the LightGBM component only — the UI must say so. One cached /api/model request.
 */
export function useExplainedByLgbmPart(): boolean {
  const m = useModel();
  return typeof m.data?.selected === "string" && m.data.selected.startsWith("ensemble");
}
