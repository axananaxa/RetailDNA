import type { CommercialStateFields, QuantileFields } from "./commercial";
/**
 * API types — mirror of docs/API_CONTRACT.md (v1).
 * Change only together with the contract and backend/app/schemas.
 */

export type Risk = "low" | "medium" | "high";
export type Action = "current" | "new" | "do_not_sell" | "verify";
export type Kind = "historical" | "forecast" | "scenario";

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface Recommendation extends QuantileFields, CommercialStateFields {
  rank: number;
  rep_id: string;
  rep_name: string;
  outlet_id: string;
  outlet_type: string;
  district: string;
  locality: string;
  is_new_outlet: boolean;
  sku_id: string;
  sku_name: string;
  group: string;
  units: number;
  amount_kzt: number;
  kg: number;
  price_kzt: number;
  min_pack: number;
  packs_2m: number;
  p_pack: number | null;
  expected_value_kzt: number;
  risk: Risk;
  category: string;
  category_label: string;
  reason: string;
  drivers: string[];
}

export interface PlanRow extends QuantileFields, CommercialStateFields {
  rep_id: string;
  outlet_id: string;
  outlet_type: string;
  sku_id: string;
  sku_name: string;
  group: string;
  action: Action;
  units: number;
  amount_kzt: number;
  kg: number;
  reason: string;
  risk: Risk | null;
  last_shipment: string | null;
  n_shipments: number | null;
}

export interface OutletRow {
  outlet_id: string;
  type: string;
  district: string;
  locality: string;
  area_m2: number | null;
  checkouts: number | null;
  is_key_account: boolean;
  opened_at: string | null;
  is_new: boolean;
  rep_id: string;
  rep_name: string;
  supervisor_id: string;
  n_skus: number;
  units_month: number;
  amount_month: number;
  kg_month: number;
  top_group: string | null;
  potential_amount: number;
  n_opportunities: number;
  n_dns: number;
}

/* ---------- /api/meta ---------- */
export interface Meta {
  product_name: string;
  tagline: string;
  version: string;
  history_start: string;
  history_end: string;
  forecast_period: string;
  placement_month: string;
  counts: {
    outlets: number;
    skus: number;
    reps: number;
    supervisors: number;
    shipment_rows_raw: number;
    shipment_rows_clean: number;
  };
  generated_at: string;
}

/* ---------- /api/overview ---------- */
export interface OverviewKpis {
  outlets: number;
  active_outlets: number;
  skus: number;
  reps: number;
  hist_amount_kzt: number;
  hist_units: number;
  hist_kg: number;
  monthly_avg_amount_kzt: number;
  current_pairs: number;
  rec_new_count: number;
  rec_new_amount_kzt: number;
  rec_new_units: number;
  rec_new_kg: number;
  dns_count: number;
  verify_count: number;
}

export interface MonthlyPoint {
  month: string;
  units: number;
  amount_kzt: number;
  kg: number;
  active_outlets: number;
}

export interface GroupStat {
  group: string;
  amount_kzt: number;
  units: number;
  share: number;
  n_skus: number;
  coverage: number;
}

export interface OutletTypeStat {
  type: string;
  n_outlets: number;
  amount_kzt: number;
  share: number;
}

export interface RiskStat {
  risk: Risk;
  count: number;
  amount_kzt: number;
}

export interface ModelSummary {
  logmae: number;
  ratio_x: number;
  baseline_logmae: number;
  baseline_ratio_x: number;
  wape: number;
  within30: number;
}

export interface Overview {
  kpis: OverviewKpis;
  monthly: MonthlyPoint[];
  groups: GroupStat[];
  outlet_types: OutletTypeStat[];
  risk: RiskStat[];
  top_opportunities: Recommendation[];
  model: ModelSummary;
}

/* ---------- /api/outlets ---------- */
export interface OutletQuery {
  search?: string;
  type?: string;
  district?: string;
  locality?: string;
  rep_id?: string;
  supervisor_id?: string;
  key_account?: "0" | "1";
  is_new?: "0" | "1";
  group?: string;
  sort?: keyof OutletRow | string;
  order?: "asc" | "desc";
  page?: number;
  page_size?: number;
}

export interface RepRef {
  rep_id: string;
  rep_name: string;
  supervisor_id: string;
}

export interface OutletFilters {
  types: string[];
  districts: string[];
  localities: string[];
  groups: string[];
  reps: RepRef[];
  supervisors: string[];
}

export type ProductStatus =
  | "current"
  | "do_not_sell"
  | "verify"
  | "recommended"
  | "opportunity"
  | "not_recommended"
  | "validation";

export interface OutletDetailRow extends OutletRow {
  months_active: number;
  first_shipment: string | null;
  order_interval_days: number | null;
}

export interface OutletMonthly {
  month: string;
  units: number;
  amount_kzt: number;
  kind: Kind;
}

export interface OutletGroupShare {
  group: string;
  amount_kzt: number;
  share: number;
  peer_share: number;
}

export interface DnaPoint {
  group: string;
  index: number;
  label: string;
}

export interface OutletProduct {
  sku_id: string;
  sku_name: string;
  group: string;
  price_kzt: number;
  min_pack: number;
  status: ProductStatus;
  units: number;
  amount_kzt: number;
  kind: "historical" | "forecast";
  category: string;
  category_label: string;
  risk: Risk | null;
  last_shipment: string | null;
  n_shipments: number;
  reason: string;
  /** Present in real responses (not in contract v1). */
  p_pack?: number | null;
}

export interface SimilarOutlet {
  outlet_id: string;
  type: string;
  district: string;
  similarity: number;
  amount_month: number;
  n_skus: number;
}

export interface OutletRisk {
  sku_id: string | null;
  sku_name: string | null;
  /** "new_outlet" (sku_id null) is sent by the backend in addition to the contract kinds. */
  kind: "do_not_sell" | "verify" | "irregular" | "new_outlet" | string;
  message: string;
}

export interface OutletDetail {
  outlet: OutletDetailRow;
  monthly: OutletMonthly[];
  groups: OutletGroupShare[];
  dna: DnaPoint[];
  products: OutletProduct[];
  recommendations: Recommendation[];
  similar: SimilarOutlet[];
  risks: OutletRisk[];
}

/* ---------- /api/products ---------- */
export interface ProductRow {
  sku_id: string;
  name: string;
  group: string;
  price_kzt: number;
  weight_kg: number;
  min_pack: number;
  n_outlets: number;
  coverage: number;
  units_month: number;
  amount_month: number;
  avg_units_per_outlet: number;
  potential_outlets: number;
  potential_amount: number;
  n_dns: number;
  val_n: number;
  val_logmae: number;
  trend: number[];
}

export interface ProductMonthly {
  month: string;
  units: number;
  amount_kzt: number;
  n_outlets: number;
}

export interface ProductByType {
  type: string;
  n_outlets: number;
  coverage: number;
  median_units: number;
  forecast_median_new: number;
}

export interface ProductCategory {
  code: string;
  label: string;
  description: string;
  n_outlets: number;
  median_potential: number;
  example_outlet: string;
  /** Extra fields sent by the backend. */
  p25?: number;
  p75?: number;
  share_stocked?: number;
  top_type?: string;
}

export interface RelatedProduct {
  sku_id: string;
  name: string;
  lift: number;
  co_share: number;
}

export interface ForecastQuality {
  n: number;
  logmae: number;
  wape: number;
  bias: number;
  baseline_logmae: number;
}

export interface SelectionBias {
  stocked_median: number;
  new_median_forecast: number;
  ratio: number;
}

export interface ProductDetail {
  product: ProductRow;
  monthly: ProductMonthly[];
  by_type: ProductByType[];
  categories: ProductCategory[];
  related: RelatedProduct[];
  top_new_outlets: Recommendation[];
  forecast_quality: ForecastQuality;
  selection_bias: SelectionBias;
}

/* ---------- /api/forecast ---------- */
export type ForecastStatus = "stocked" | "eligible" | "validation" | "recommended";
export type Effect = "up" | "down" | "neutral";

export interface ForecastCurrent {
  units: number;
  amount_kzt: number;
  n_shipments: number;
  last_shipment: string | null;
}

export interface ForecastPrediction extends QuantileFields {
  units: number;
  amount_kzt: number;
  kg: number;
  low: number;
  high: number;
  packs_2m: number;
  min_pack: number;
  p_pack: number | null;
  risk: Risk;
  risk_reasons: string[];
  kind: "forecast";
  expected_value_kzt?: number;
}

export interface ForecastDriver {
  label: string;
  value: string;
  effect: Effect;
  /** Full human sentence (sent by the backend). */
  text?: string;
}

export interface ForecastEvidence {
  category: string;
  category_label: string;
  category_median: number;
  same_type_median: number;
  stocked_peers_median: number;
  similar_outlets: { outlet_id: string; type: string; units: number; similarity: number }[];
}

export interface ForecastHistoryPoint {
  month: string;
  outlet_units: number;
  group_units: number;
}

/** The contract leaves the exact shape open; handled defensively. */
export type ValidationActual = number | { units?: number; amount_kzt?: number; [k: string]: unknown } | null;

export interface Forecast {
  outlet: OutletRow;
  product: ProductRow;
  status: ForecastStatus;
  current: ForecastCurrent | null;
  prediction: ForecastPrediction | null;
  explanation: { summary: string; drivers: ForecastDriver[] };
  evidence: ForecastEvidence;
  history: ForecastHistoryPoint[];
  validation_actual: ValidationActual;
}

/* ---------- /api/simulate ---------- */
export interface SimulateRequest {
  outlet_id: string;
  sku_ids: string[];
}

export interface SimulateItem {
  sku_id: string;
  sku_name: string;
  group: string;
  units: number;
  amount_kzt: number;
  kg: number;
  min_pack: number;
  packs_2m: number;
  p_pack: number | null;
  risk: Risk;
  eligible: boolean;
  note: string;
  kind: "scenario";
  min_pack_cost_kzt?: number;
  expected_value_kzt?: number;
}

export interface SimulateResponse {
  outlet: OutletRow;
  baseline: { units_month: number; amount_month: number; kg_month: number; n_skus: number; kind: "historical" };
  items: SimulateItem[];
  totals: {
    units: number;
    amount_kzt: number;
    kg: number;
    expected_value_kzt: number;
    high_risk: number;
    min_pack_cost_kzt: number;
  };
  disclaimer: string;
}

/* ---------- /api/reps ---------- */
export interface RiskCounts {
  low: number;
  medium: number;
  high: number;
}

export interface RepRow {
  rep_id: string;
  rep_name: string;
  supervisor_id: string;
  n_outlets: number;
  current_units: number;
  current_amount: number;
  current_kg: number;
  n_new: number;
  new_units: number;
  new_amount: number;
  new_kg: number;
  n_dns: number;
  n_verify: number;
  risk: RiskCounts;
}

export interface RepDetail {
  rep: RepRow;
  current: PlanRow[];
  new: Recommendation[];
  do_not_sell: PlanRow[];
  verify: PlanRow[];
  candidates: Recommendation[];
}

/* ---------- /api/risk ---------- */
export type RiskKind = "do_not_sell" | "verify" | "pack_risk" | "low_demand";

export interface IrregularProduct {
  sku_id: string;
  name: string;
  group: string;
  stale_share: number;
  cv_interval: number;
  n_pairs: number;
}

export interface RiskResponse {
  summary: {
    do_not_sell: number;
    verify: number;
    pack_risk: number;
    low_demand: number;
    frozen_amount_kzt: number;
  };
  irregular_products: IrregularProduct[];
  items: Paged<PlanRow | Recommendation>;
}

/* ---------- /api/model ---------- */
export interface ModelMetrics {
  logmae: number;
  wape: number;
  within30: number;
  pred_actual: number;
}

export interface ModelEntry extends ModelMetrics {
  name: string;
  label: string;
  description: string;
  ratio_x: number;
  n: number;
}

export interface ModelBreakdown {
  group?: string;
  type?: string;
  segment?: string;
  n: number;
  model: ModelMetrics;
  baseline: ModelMetrics;
}

export interface ModelLargestError {
  outlet_id: string;
  sku_id: string;
  sku_name: string;
  type: string;
  actual: number;
  pred: number;
  abs_log_err: number;
  comment: string;
}

export interface ModelReport {
  selected: string;
  models: ModelEntry[];
  by_group: ModelBreakdown[];
  by_type: ModelBreakdown[];
  by_outlet_age: ModelBreakdown[];
  largest_errors: ModelLargestError[];
  selection_bias: Record<string, unknown>;
  segmentation: {
    k_comparison: { k: number; s2_logmae?: number; within_cv?: number; [k: string]: unknown }[];
    chosen_k: number;
    stability: Record<string, unknown>;
  };
  feature_importance: { feature: string; label: string; importance: number }[];
  data_quality: Record<string, unknown>;
  p_pack_calibration: { bin: string; predicted: number; observed: number; n: number }[];
  notes: string[];
  /* Present in the real report (ML v1.1–v1.4), not listed in contract v1; optional and read defensively. */
  generated_at?: string;
  by_group_history?: ModelBreakdown[];
  by_sku?: Record<string, unknown>[];
  cv?: Record<string, unknown>;
  p_pack_brier?: number;
  p_pack_brier_constant?: number;
  stale_rule_validation?: Record<string, unknown>;
  utility_backtest?: Record<string, unknown>;
  val_success_share?: number;
}

/* ---------- /api/supervisors ---------- */
export interface SupervisorRow {
  supervisor_id: string;
  n_reps: number;
  n_outlets: number;
  current_amount: number;
  new_amount: number;
  new_units: number;
  n_new: number;
  n_dns: number;
  risk: RiskCounts;
}

export interface SupervisorDetail {
  supervisor: SupervisorRow;
  reps: RepRow[];
  top_new: Recommendation[];
  top_risks: PlanRow[];
}

/* ---------- /api/segments ---------- */
export interface SegmentsResponse {
  sku_id: string;
  name: string;
  categories: ProductCategory[];
  k_comparison: { k: number; within_cv: number; s2_logmae: number }[];
  distribution: { code: string; n: number; min: number; median: number; max: number }[];
}

export interface Health {
  status: string;
  artifacts: boolean;
}
