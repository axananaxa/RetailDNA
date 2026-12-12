# CLAUDE.md — RETAIL DNA

Retail-distribution intelligence for the XCELERATE / metrix case: forecast demand for new product placements
(outlet × SKU), segment outlets per product, and build monthly plans for 30 sales reps.
Read `xcelerate-metrix-case/case.md` (source of truth) and `docs/ARCHITECTURE.md` first.

## Commands (Windows, PowerShell, from repo root)

```powershell
python -m venv .venv; .venv\Scripts\python.exe -m pip install -r requirements.txt   # once
.venv\Scripts\python.exe run_pipeline.py            # artifacts/ + submission/ (17-26 min, limit 30); --fast for dev; --model lgbm = v1.1 fallback (7-10 min)
.venv\Scripts\python.exe run_pipeline.py --data D:\other\data   # other data folder
.venv\Scripts\python.exe -m pytest -q               # API contract + submission rule tests (need artifacts)
.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
cd frontend; npm.cmd install; npm.cmd run dev        # http://127.0.0.1:5173 (proxies /api -> :8000)
cd frontend; npm.cmd run build                       # dist/ is then also served by the backend at :8000
```
Use `npm.cmd`, not `npm`, in PowerShell. The `python` alias on this machine is unreliable — use `.venv\Scripts\python.exe`.

## Module boundaries

* `ml/` — all data science. Never imports from `backend/`.
* `backend/` — reads `artifacts/` only (never raw CSV, never trains). May import `ml.recommendations.explain`
  (shared explanation texts) and nothing heavy from `ml`.
* `frontend/` — talks to the API only through `src/services/api.ts`, typed by `src/types/api.ts`.
* The contract `docs/API_CONTRACT.md` ⇄ `backend/app/schemas/api.py` ⇄ `frontend/src/types/api.ts` changes together.
* Do not edit `xcelerate-metrix-case/` (original case files).

## Business rules that must never break

* Data folder is configured in ONE place: `ml/config.py: DATA` (env `RETAILDNA_DATA` or `--data`).
* Fixed seed (`config.SEED = 42`); the pipeline must be deterministic and finish < 30 min.
* Target = average monthly units in Jan–Feb 2027 after placement in Dec 2026; metric = MAE of `ln(1+units)`.
* Shipments are deliveries to outlets, not shelf sales — say "отгрузки", never "продажи с полки" as fact.
* `new` rows: ≤ 15 per rep; outlet must belong to the rep; SKU never shipped to the outlet (any raw line); pair not in
  `val_pairs.csv`. Enforced in `ml/recommendations/plan.py`, tested in `tests/test_submission.py`.
* A placement that does not sell one `min_pack` in 2 months costs `min_pack × price` → recommendations are ranked by
  expected utility (`ml/recommendations/risk.py`), not by forecast units.
* `categories.csv`: every outlet × SKU; key accounts → `KA`; 3–6 categories per SKU for others.
* `amount_kzt = units × price_kzt`, `kg = units × weight_kg`, computed from the rounded units.
* Validation is out-of-fold, GroupKFold by outlet. Never report metrics on rows used for training. Never invent numbers:
  every metric shown in UI/docs comes from `artifacts/model_report.json`.
* One empty month is not evidence of zero demand: do-not-sell uses each pair's own ordering rhythm.

## Conventions

* Python: type hints, pandas vectorised ops, functions small; Russian for user-facing strings, English for code.
* UI language Russian, strings in `frontend/src/i18n/ru.ts`; branding in `frontend/src/config/brand.ts`.
* Mark provenance in UI: historical / forecast / scenario.
* Commit messages: imperative, scoped (`ml: …`, `api: …`, `fe: …`, `docs: …`).
