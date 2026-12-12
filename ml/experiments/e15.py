"""v1.4 full check of the finalists against production v1.3 (run after prep_v14.py; uses the production Forecaster).

Pre-registered on 12.12.2026, before any full-config result was seen:
  PROD  production v1.3 exactly (Forecaster defaults: LightGBM 5 seeds + CatBoost 1 seed, peer model for new outlets)
  C1    PROD + EB + PET + SEM features in all three models (LightGBM, CatBoost, new-outlet LightGBM)
  C2    PROD + masked-pair rows (masks 0-9, target y_q = steady-state units/month, flag is_mask) in all three models;
        weight chosen ONLY by nested CV inside each outer training fold (grid 0 / 0.02 / 0.05 / 0.1, LightGBM 1 seed,
        inner GroupKFold(4) by outlet on the outer-train val rows)
  C3    C1 + C2, run only if C1 and C2 both pass (E15_CONFIGS=C3)
  Splits: main (GroupKFold by outlet, seed 42) + 3 reshuffled outlet splits (as e11: seeds 1-3, model seed 100*split).
  The same folds and seeds are used for every config within a split.
Acceptance (all required):
  a) main split: paired outlet-bootstrap 95% CI of delta LogMAE (config - PROD) entirely below 0;
  b) delta < 0 on each of the 3 reshuffled splits;
  c) pooled over the 3 reshuffled splits (per-pair delta averaged over splits, then outlet bootstrap): one-sided
     bootstrap p < 0.05 after Holm correction over the candidates tested, AND pooled delta <= -0.002
     (-0.002 = lower end of the selection optimism estimated for ~47 variants compared on the same val labels);
  d) S2 proxy (k = 6, production thresholds) not worse than PROD on the main split;
  e) S3: OOF utility of the production strategy (EV, p >= 0.5, top-15 per rep among val pairs) >= 99 % of PROD
     (noise tolerance: one failed recommendation of a typical pack ~ 0.5 %).
  Reshuffled splits reuse the same 2000 labels: they test robustness to the fold assignment, not generalisation.
Run: cd ml/experiments; EXP_CACHE=cache_v14.pkl [E15_CONFIGS=PROD,C1,C2] python e15.py
"""
import os
os.environ.setdefault("EXP_CACHE", "cache_v14.pkl")
from harness import *
from ml.models.forecaster import Forecaster
from ml.segmentation import categories as seg
from v14_features import EB, PET, SEM

T0 = time.time()
CONFIGS = os.environ.get("E15_CONFIGS", "PROD,C1,C2").split(",")
MK = pickle.load(open("masks.pkl", "rb"))["rows"]
EXTRA = MK[MK["y_q"].notna()].drop(columns=["y_23"]).rename(columns={"y_q": "y"})
assert not set(zip(EXTRA.outlet_id, EXTRA.sku_id)) & set(zip(raw.val.outlet_id, raw.val.sku_id))
base_val = C["base_val"]

def make(cfg, folds_, seed0):
    kw = dict(oof_only=True, folds=folds_, seed0=seed0)
    if cfg in ("C1", "C3"): kw["extra_features"] = EB + PET + SEM
    if cfg in ("C2", "C3"): kw.update(extra_rows=EXTRA, extra_weight="nested")
    return Forecaster(**kw)

uo = np.unique(v["outlet_id"].astype(str))
SPLITS = {0: (None, config.SEED)}
for sp in (1, 2, 3):
    perm = {o: i for i, o in enumerate(np.random.default_rng(sp).permutation(uo))}
    gid = v["outlet_id"].astype(str).map(perm).to_numpy()
    SPLITS[sp] = (list(GroupKFold(n_splits=5).split(v, ly, groups=gid % 5 * 100000 + gid)), 100 * sp)

OUT = pickle.load(open("e15.pkl", "rb")) if os.path.exists("e15.pkl") else {}
for cfg in CONFIGS:
    for sp, (fo, s0) in SPLITS.items():
        if (cfg, sp) in OUT:
            continue
        t = time.time(); fc = make(cfg, fo, s0)
        r = fc.fit_predict(raw.val, grid, bt, base_val)
        p = np.log1p(r.oof[f"pred_{r.selected}"].to_numpy())
        OUT[(cfg, sp)] = dict(p=p, w=fc.extra_weights_chosen, sec=time.time() - t, folds=fo or folds,
                              plan=fc.parallel_plan)
        pickle.dump(OUT, open("e15.pkl", "wb"))
        print(f"{cfg:4s} split {sp}: LogMAE {np.mean(np.abs(p - ly)):.4f}  extra weights {fc.extra_weights_chosen}  "
              f"{time.time()-t:.0f}s  workers {fc.parallel_plan.get('workers')}  [{time.time()-T0:.0f}s]", flush=True)
print(f"runs done [{time.time()-T0:.0f}s]")
