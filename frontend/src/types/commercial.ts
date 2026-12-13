/**
 * Commercial blocks v1.5 — types follow API_COMMERCIAL.md (backend commit 7358e4d) exactly.
 * Every response is a CommercialBlock<T>: available=false or data=null -> the UI hides the block (never draws zeros).
 */
export type Provenance = "historical" | "forecast" | "scenario";

export interface CommercialBlock<T> {
  available: boolean;
  provenance: Provenance;
  status: "accepted" | "report_only" | "pending" | string;
  headline_ru: string | null;
  notes_ru: string[];
  assumptions_ru: string[];
  source: string;
  data: T | null;
}

export type CommercialKey = "replay" | "dns-quality" | "intervals-quality" | "frontier" | "season";
export type CommercialIndex = Partial<
  Record<CommercialKey, { available: boolean; status: string; provenance: Provenance; headline_ru: string | null }>
>;

/* ---------- 1. replay (historical) ---------- */
export interface ReplayPolicy {
  label_ru: string;
  placements: number;
  frozen_kzt: number;
  shipments_kzt: number;
  utility_kzt: number;
}
export interface ReplayData {
  period_ru: string;
  history: {
    n_placements: number;
    fail_share: number;
    frozen_kzt: number;
    by_group: { group: string; n: number; fail_share: number; frozen_kzt: number }[];
    by_cohort: { cohort: string; n: number; fail_share: number }[];
  };
  filter: {
    auc: number;
    threshold: number;
    frozen_removed_share: number;
    sales_kept_share: number;
    placements_kept_share: number;
    ci95: { auc: [number, number]; frozen_removed_share: [number, number]; sales_kept_share: [number, number] };
  };
  money: {
    rep_policy: ReplayPolicy;
    model_filter: ReplayPolicy;
    group_rule: ReplayPolicy;
    utility_gain_kzt: number;
    utility_gain_ci95_kzt: [number, number];
  };
  by_group: { group: string; n: number; auc: number; frozen_removed_share: number; sales_kept_share: number }[];
  threshold_curve: { threshold: number; frozen_removed_share: number; sales_kept_share: number; placements_kept_share: number }[];
  criterion: { auc_min: number; frozen_removed_min: number; sales_kept_min: number; passed: boolean };
  reproducibility: { command: string; verified_clean_checkout: boolean; commit: string | null; runtime_s: number };
}

/* ---------- 2. dns-quality (historical + forecast) ---------- */
export interface DnsStats {
  pairs_checked: number;
  outlets_checked: number;
  precision_pairs: number;
  false_refusal_share_pairs: number;
  precision_outlets: number;
  false_refusal_share_outlets: number;
  outlets_all_correct_share: number;
  false_refusals: number;
  false_refusal_kzt: number;
  recall_dead: number;
  ci95?: { precision_pairs: [number, number]; precision_outlets: [number, number]; recall_dead: [number, number] };
}
export interface DnsQualityData {
  faq_criterion_ru: string;
  observed: DnsStats & {
    cutoffs: string[];
    horizon_months: number;
    by_cutoff: (DnsStats & { cutoff: string })[];
    by_reason: { reason: "single" | "dead" | "no_net" | string; reason_ru: string; pairs: number; precision_pairs: number }[];
    by_group: { group: string; pairs: number; precision_pairs: number }[];
    by_type: { type: string; pairs: number; precision_pairs: number }[];
    baselines: { starter_10w: DnsStats; random_stocked_pair: { share_below_min_pack: number } };
  };
  current_list: {
    provenance: "forecast";
    stocked_rows: number;
    trap_rows: number;
    stocked_by_reason: Record<string, number>;
    expected_precision_pairs_estimate: number;
    estimate_note_ru: string;
  };
  forecast_only: { provenance: "forecast"; pairs: number; outlets: number; expected_correct_share: number; p_pack_mean: number };
  arithmetic_check: { rows: number; amount_errors: number; kg_errors: number };
  scenario_pause_to_verify?: {
    label_ru: string;
    selection_ru: string;
    holdout_cutoffs: string[];
    current_rule: DnsStats;
    pause_to_verify: DnsStats;
    delta: { precision_pairs: number; recall_dead: number; false_refusals: number; false_refusal_kzt: number };
    rows_moved_in_current_list: number;
    applied_to_submission: boolean;
  };
  rules_compare?: {
    rules: Record<"R0" | "R1" | "R2", { rule_ru: string; all_cutoffs: DnsStats; holdout_2026_08_09: DnsStats }>;
    choice: { rule: string; why_ru: string };
    reduction_vs_R0_kzt: { R1: number; R2: number; note_ru: string };
    criterion_ru: string;
    caveats_ru: string[];
  };
}

/* ---------- 3. intervals-quality (forecast) ---------- */
export interface IntervalsQualityData {
  nominal: number;
  coverage: number;
  below_p10: number;
  above_p90: number;
  pinball: { units: Record<string, number>; log: Record<string, number> };
  by_group: { group: string; coverage: number }[];
}

/** Optional P10/P50/P90 fields added to Recommendation, PlanRow (new) and /api/forecast prediction. */
export interface QuantileFields {
  p10_units?: number | null;
  p50_units?: number | null;
  p90_units?: number | null;
}
export interface CommercialStateFields {
  commercial_state?: "continue" | "check" | "stop" | "place" | null;
  commercial_state_ru?: string | null;
  check_kind?: "pause" | "stock" | null;
}

/* ---------- 4. optimizer (scenario) ---------- */
export interface OptimizeRequest {
  budget_kzt?: number | null;
  max_risk_kzt?: number | null;
  scope?: "per_rep" | "total";
  min_p?: number;
  max_per_rep?: number;
  max_per_outlet?: number | null;
  rep_id?: string | null;
}
export type OptimizeStatus = "optimal" | "time_limit" | "infeasible" | "unbounded" | "error";
export interface OptimizeTotals {
  placements: number;
  expected_value_kzt: number;
  budget_used_kzt: number;
  expected_risk_kzt: number;
}
export interface OptimizeRow {
  rep_id: string;
  rank: number;
  outlet_id: string;
  sku_id: string;
  sku_name: string;
  group: string;
  outlet_type: string;
  units: number;
  amount_kzt: number;
  p_pack: number;
  expected_value_kzt: number;
  first_pack_cost_kzt: number;
  expected_frozen_kzt: number;
  in_official_plan: boolean;
}
export interface LimitUsage {
  rep_id: string | null;
  budget_limit_kzt: number | null;
  budget_used_kzt: number;
  budget_remaining_kzt: number | null;
  risk_limit_kzt: number | null;
  risk_used_kzt: number;
  risk_remaining_kzt: number | null;
}
export interface OptimizeData {
  status: OptimizeStatus | string;
  feasible: boolean;
  summary: OptimizeTotals & { solve_ms: number; mip_gap: number | null; n_candidates: number; baseline: OptimizeTotals };
  tradeoff: {
    n: number;
    ev_kzt: number;
    budget_kzt: number;
    risk_kzt: number;
    ev_lost_per_1000_kzt_budget_saved: number | null;
    ev_lost_per_1_kzt_risk_reduced: number | null;
    added_vs_official: number;
    dropped_vs_official: number;
  } | null;
  limits: Record<string, unknown>;
  limit_usage: LimitUsage[];
  by_rep: { rep_id: string; n: number; ev_kzt: number; budget_kzt: number; risk_kzt: number }[];
  by_group: { group: string; n: number; ev_kzt: number; budget_kzt: number; risk_kzt: number }[];
  rows: OptimizeRow[];
}
export interface FrontierPoint {
  fraction?: number;
  budget_limit_kzt?: number | null;
  expected_value_kzt: number;
  placements: number;
  budget_used_kzt: number;
  expected_risk_kzt: number;
  status: string;
  mip_gap: number | null;
  [k: string]: unknown;
}
export interface FrontierData {
  points: FrontierPoint[];
  curves?: Record<string, { limit: string; scope: string; base_kzt: number; points: FrontierPoint[] }>;
}

/* ---------- 5. season (scenario) ---------- */
export interface SeasonData {
  month: string;
  rows: number;
  total: { avg_jun_nov_kzt: number; dec_kzt: number; change_share: number };
  by_group: { group: string; season_factor: number; visit_factor: number; avg_jun_nov_kzt: number; dec_kzt: number; change_share: number }[];
}
