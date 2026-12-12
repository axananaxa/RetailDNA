# RETAIL DNA — API contract (v1)

Base URL: `http://127.0.0.1:8000/api` (Vite dev server proxies `/api` → backend).
All responses are JSON (UTF-8) unless stated otherwise. Errors: HTTP 4xx/5xx with
`{"detail": "<message in Russian>"}`.

The contract is the boundary between **frontend** (owner: team member 2) and
**backend/ML** (owner: team member 1). Change it only via PR that updates this
file, `backend/app/schemas/*.py` and `frontend/src/types/api.ts` together.

Conventions
- Money: `amount_*` in KZT (float, list price × units, before outlet discount unless noted).
- `units` — shipped pieces per month (float). `kg` — weight per month.
- Months: `"YYYY-MM"` strings. Dates: `"YYYY-MM-DD"` or `null`.
- Historical numbers are **shipments to outlets**, not shelf sales.
- `kind` fields mark data provenance: `"historical" | "forecast" | "scenario"`.
- Risk: `"low" | "medium" | "high"`.
- Product groups (Russian names are the canonical values):
  `Импульс`, `Шоколад плиточный`, `Напитки и энергетики`, `Снеки`, `Корма для животных`.
- Category codes per product: `"A"…"F"` (A = highest potential) plus `"KA"` (key accounts).

## Shared TypeScript types

```ts
export type Risk = "low" | "medium" | "high";
export type Action = "current" | "new" | "do_not_sell" | "verify";

export interface Paged<T> { items: T[]; total: number; page: number; page_size: number; }

export interface Recommendation {
  rank: number;                 // rank inside rep's list (1..15) or global rank
  rep_id: string; rep_name: string;
  outlet_id: string; outlet_type: string; district: string; locality: string;
  is_new_outlet: boolean;
  sku_id: string; sku_name: string; group: string;
  units: number;                // forecast units / month (Jan–Feb 2027 average)
  amount_kzt: number;           // units × price
  kg: number;                   // units × weight
  price_kzt: number; min_pack: number;
  packs_2m: number;             // 2*units/min_pack — how many min packs sold in 2 months
  p_pack: number | null;        // validated P(sell ≥ 1 min pack in 2 months), null if not available
  expected_value_kzt: number;   // risk-adjusted utility used for ranking
  risk: Risk;
  category: string; category_label: string;
  reason: string;               // one human sentence (RU)
  drivers: string[];            // 2-4 short bullet explanations (RU)
}

export interface PlanRow {
  rep_id: string; outlet_id: string; outlet_type: string;
  sku_id: string; sku_name: string; group: string;
  action: Action; units: number; amount_kzt: number; kg: number;
  reason: string; risk: Risk | null;
  last_shipment: string | null; n_shipments: number | null;
}

export interface OutletRow {
  outlet_id: string; type: string; district: string; locality: string;
  area_m2: number | null; checkouts: number | null;
  is_key_account: boolean; opened_at: string | null; is_new: boolean;
  rep_id: string; rep_name: string; supervisor_id: string;
  n_skus: number;               // SKUs currently stocked
  units_month: number; amount_month: number; kg_month: number;   // historical avg / active month
  top_group: string | null;
  potential_amount: number;     // sum amount of top-5 eligible opportunities (forecast)
  n_opportunities: number;      // eligible pairs with low/medium risk
  n_dns: number;                // do_not_sell rows
}
```

## Endpoints

### `GET /api/meta`
```json
{ "product_name": "RETAIL DNA", "tagline": "...", "version": "1.0.0",
  "history_start": "2025-12-01", "history_end": "2026-11-29",
  "forecast_period": "Январь–Февраль 2027", "placement_month": "Декабрь 2026",
  "counts": {"outlets":3000,"skus":40,"reps":30,"supervisors":5,"shipment_rows_raw":578239,"shipment_rows_clean":575385},
  "generated_at": "2026-12-12T15:00:00" }
```

### `GET /api/overview`
```json
{
  "kpis": { "outlets":3000, "active_outlets":2879, "skus":40, "reps":30,
            "hist_amount_kzt":0, "hist_units":0, "hist_kg":0, "monthly_avg_amount_kzt":0,
            "current_pairs":0, "rec_new_count":0, "rec_new_amount_kzt":0, "rec_new_units":0,
            "rec_new_kg":0, "dns_count":0, "verify_count":0 },
  "monthly": [{"month":"2025-12","units":0,"amount_kzt":0,"kg":0,"active_outlets":0}],
  "groups":  [{"group":"Импульс","amount_kzt":0,"units":0,"share":0.0,"n_skus":10,"coverage":0.0}],
  "outlet_types": [{"type":"АЗС","n_outlets":0,"amount_kzt":0,"share":0.0}],
  "risk": [{"risk":"low","count":0,"amount_kzt":0}],
  "top_opportunities": ["Recommendation (10)"],
  "model": {"logmae":0.0,"ratio_x":0.0,"baseline_logmae":0.0,"baseline_ratio_x":0.0,"wape":0.0,"within30":0.0}
}
```

### `GET /api/outlets`
Query: `search` (outlet id substring), `type`, `district`, `locality`, `rep_id`,
`supervisor_id`, `key_account` (`0|1`), `is_new` (`0|1`), `group` (top group),
`sort` (any numeric/string OutletRow field, default `amount_month`), `order` (`asc|desc`),
`page` (1-based, default 1), `page_size` (default 25, max 200).
Response: `Paged<OutletRow>`.

### `GET /api/outlets/filters`
`{ "types": string[], "districts": string[], "localities": string[], "groups": string[],
   "reps": [{"rep_id","rep_name","supervisor_id"}], "supervisors": string[] }`

### `GET /api/outlets/{outlet_id}`
```json
{
  "outlet": "OutletRow + {months_active:number, first_shipment:string|null, order_interval_days:number|null}",
  "monthly": [{"month":"2025-12","units":0,"amount_kzt":0,"kind":"historical"}],
  "groups": [{"group":"Импульс","amount_kzt":0,"share":0.0,"peer_share":0.0}],
  "dna": [{"group":"Импульс","index":1.2,"label":"выше типичного"}],
  "products": [{
     "sku_id":"S01","sku_name":"...","group":"...","price_kzt":390,"min_pack":24,
     "status":"current|do_not_sell|verify|recommended|opportunity|not_recommended|validation",
     "units":0,"amount_kzt":0,             // current avg for stocked; forecast otherwise
     "kind":"historical|forecast",
     "category":"A","category_label":"...", "risk":"low|null",
     "last_shipment":"2026-11-20|null","n_shipments":0,"reason":"..."}],
  "recommendations": ["Recommendation (up to 10, eligible only)"],
  "similar": [{"outlet_id":"O0002","type":"...","district":"...","similarity":0.93,"amount_month":0,"n_skus":0}],
  "risks": [{"sku_id":"S01","sku_name":"...","kind":"do_not_sell|verify|irregular","message":"..."}]
}
```

### `GET /api/products`
List of 40:
`{ sku_id, name, group, price_kzt, weight_kg, min_pack, n_outlets, coverage, units_month,
   amount_month, avg_units_per_outlet, potential_outlets, potential_amount, n_dns,
   val_n, val_logmae, trend: number[12] }`

### `GET /api/products/{sku_id}`
```json
{ "product": "ProductRow",
  "monthly": [{"month":"2025-12","units":0,"amount_kzt":0,"n_outlets":0}],
  "by_type": [{"type":"АЗС","n_outlets":0,"coverage":0.0,"median_units":0.0,"forecast_median_new":0.0}],
  "categories": [{"code":"A","label":"...","description":"...","n_outlets":0,"median_potential":0.0,"example_outlet":"O0001"}],
  "related": [{"sku_id":"S02","name":"...","lift":1.4,"co_share":0.55}],
  "top_new_outlets": ["Recommendation (20)"],
  "forecast_quality": {"n":0,"logmae":0.0,"wape":0.0,"bias":1.0,"baseline_logmae":0.0},
  "selection_bias": {"stocked_median":0.0,"new_median_forecast":0.0,"ratio":0.0} }
```

### `GET /api/forecast?outlet_id=O0001&sku_id=S01`
```json
{ "outlet": "OutletRow", "product": "ProductRow",
  "status": "stocked|eligible|validation|recommended",
  "current": {"units":0,"amount_kzt":0,"n_shipments":0,"last_shipment":"..."} ,
  "prediction": {"units":0,"amount_kzt":0,"kg":0,"low":0,"high":0,"packs_2m":0,"min_pack":0,
                 "p_pack":0.8,"risk":"low","risk_reasons":["..."],"kind":"forecast"},
  "explanation": {"summary":"...", "drivers":[{"label":"...","value":"...","effect":"up|down|neutral"}]},
  "evidence": {"category":"B","category_label":"...","category_median":0.0,"same_type_median":0.0,
               "stocked_peers_median":0.0, "similar_outlets":[{"outlet_id":"...","type":"...","units":0.0,"similarity":0.9}]},
  "history": [{"month":"2025-12","outlet_units":0,"group_units":0}],
  "validation_actual": null }
```
`current` is null when not stocked. `validation_actual` is the labelled answer only for
`val_pairs` (shown as “факт проверки”).

### `POST /api/simulate`
Body `{ "outlet_id": "O0001", "sku_ids": ["S01","S19"] }` (1–15 SKUs).
```json
{ "outlet": "OutletRow",
  "baseline": {"units_month":0,"amount_month":0,"kg_month":0,"n_skus":0,"kind":"historical"},
  "items": [{"sku_id":"S01","sku_name":"...","group":"...","units":0,"amount_kzt":0,"kg":0,"min_pack":24,
             "packs_2m":0,"p_pack":0.7,"risk":"medium","eligible":true,"note":"...","kind":"scenario"}],
  "totals": {"units":0,"amount_kzt":0,"kg":0,"expected_value_kzt":0,"high_risk":0,"min_pack_cost_kzt":0},
  "disclaimer": "Валовая оценка отгрузок новых товаров, не гарантированный прирост выручки точки." }
```

### `GET /api/reps`
`[{ rep_id, rep_name, supervisor_id, n_outlets, current_units, current_amount, current_kg,
    n_new, new_units, new_amount, new_kg, n_dns, n_verify, risk: {low,medium,high} }]`

### `GET /api/reps/{rep_id}`
`{ rep: RepRow, current: PlanRow[], new: Recommendation[], do_not_sell: PlanRow[], verify: PlanRow[],
   candidates: Recommendation[] /* next 30 eligible, for what-if */ }`

### `GET /api/reps/{rep_id}/export.csv`
CSV (UTF-8 with BOM) — the rep's rows of `plan.csv` with readable names.

### `GET /api/risk`
Query `page`, `page_size`, `kind` (`do_not_sell|verify|pack_risk|low_demand`).
```json
{ "summary": {"do_not_sell":0,"verify":0,"pack_risk":0,"low_demand":0,"frozen_amount_kzt":0},
  "irregular_products": [{"sku_id":"S01","name":"...","group":"...","stale_share":0.1,"cv_interval":0.4,"n_pairs":0}],
  "items": "Paged<PlanRow | Recommendation>" }
```

### `GET /api/model`
Contents of `artifacts/model_report.json` (see `docs/MODEL_EXPLANATION.md`):
```json
{ "selected": "hybrid",
  "models": [{"name":"baseline","label":"...","description":"...","logmae":0,"ratio_x":0,"wape":0,"within30":0,"pred_actual":0,"n":2000}],
  "by_group": [{"group":"...","n":0,"model":{"logmae":0,"wape":0,"within30":0,"pred_actual":0},"baseline":{...}}],
  "by_type": [ "same shape with key 'type'" ],
  "by_outlet_age": [ "same shape with key 'segment' (new/established)" ],
  "largest_errors": [{"outlet_id":"...","sku_id":"...","sku_name":"...","type":"...","actual":0,"pred":0,"abs_log_err":0,"comment":"..."}],
  "selection_bias": {"...": "..."},
  "segmentation": {"k_comparison":[{"k":3,"s2_logmae":0}], "chosen_k":0, "stability": {"changed_share":0}},
  "feature_importance": [{"feature":"...","label":"...","importance":0}],
  "data_quality": {"...": "..."},
  "p_pack_calibration": [{"bin":"0-0.2","predicted":0,"observed":0,"n":0}],
  "notes": ["..."] }
```

### `GET /api/supervisors`
`[{ supervisor_id, n_reps, n_outlets, current_amount, new_amount, new_units, n_new, n_dns, risk:{low,medium,high} }]`

### `GET /api/supervisors/{supervisor_id}`
`{ supervisor: SupervisorRow, reps: RepRow[], top_new: Recommendation[], top_risks: PlanRow[] }`

### `GET /api/segments/{sku_id}`
`{ sku_id, name, categories: [...as in product...], k_comparison: [{"k":3,"within_cv":0,"s2_logmae":0}],
   distribution: [{"code":"A","n":0,"min":0,"median":0,"max":0}] }`

### `GET /api/health` → `{"status":"ok","artifacts":true}`
