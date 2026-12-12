"""v1.4: where does Forecaster time go? Wraps the LightGBM fits, CatBoost task runner and grid contributions with timers.
Run: cd ml/experiments; EXP_CACHE=cache_nb.pkl [RETAILDNA_MAX_WORKERS=1] python p2_profile.py"""
import os
os.environ.setdefault("EXP_CACHE", "cache_nb.pkl")
from harness import *
import ml.models.forecaster as FM
T = {"lgb_fit": 0.0, "lgb_n": 0, "cat_tasks": 0.0}
of, orun = FM.Forecaster._fit, FM.run_tasks
def fit(self, *a, **k):
    t = time.time(); r = of(self, *a, **k); T["lgb_fit"] += time.time() - t; T["lgb_n"] += 1; return r
def run(*a, **k):
    t = time.time(); r = orun(*a, **k); T["cat_tasks"] += time.time() - t; T["plan"] = r[1]; return r
FM.Forecaster._fit, FM.run_tasks = fit, run
t = time.time(); r = FM.Forecaster().fit_predict(raw.val, grid, bt, C["base_val"]); tot = time.time() - t
print(f"Forecaster total {tot:.0f}s | LightGBM fit calls {T['lgb_n']} ({T['lgb_fit']:.0f}s) | CatBoost tasks {T['cat_tasks']:.0f}s {T.get('plan')} "
      f"| other (predict, contributions, prep) {tot - T['lgb_fit'] - T['cat_tasks']:.0f}s | LogMAE {score(r.oof['pred_ensemble_v13'], r.oof['y'])['logmae']:.4f}")
