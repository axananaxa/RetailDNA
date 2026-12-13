"""E17 (v1.5): ensemble weight LightGBM vs CatBoost (established outlets; new outlets keep the v1.3 model).

Pre-registered: w ∈ {0.3, 0.4, 0.5, 0.6, 0.7} for LightGBM in log space, chosen by NESTED CV — on the OOF rows of the
other outlets only, applied to held-out outlets (production folds + 20 random outlet splits). Same acceptance as E16:
pooled Δ < 0 with outlet-bootstrap CI upper < 0, ≥ 4/5 production folds, ≥ 18/20 random splits.
Reuses the OOF cached by e16_posthoc.py (production run, 5 seeds).
"""
import sys
from pathlib import Path
import numpy as np, pandas as pd
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from sklearn.model_selection import GroupKFold
from ml import config

oof = pd.read_parquet(config.ARTIFACTS / "experiments" / "e16_oof.parquet")
ly = np.log1p(oof["y"].to_numpy())
L, C, E = (np.log1p(oof[c].clip(lower=0).to_numpy()) for c in ("pred_hybrid_lgbm", "pred_catboost", "pred_ensemble_v13"))
new = oof["is_new"].to_numpy() == 1
est = ~new
print("check: ensemble == 0.5L+0.5C on established:", float(np.abs(E[est] - (0.5 * L[est] + 0.5 * C[est])).max()))
W = [0.3, 0.4, 0.5, 0.6, 0.7]
blend = lambda w: np.where(new, E, w * L + (1 - w) * C)
for w in W:
    print(f"  w={w}: LogMAE {np.abs(blend(w) - ly).mean():.4f} (in-sample, for reference only)")
base = np.abs(E - ly)
def nested(groups_splits):
    p = E.copy(); chosen = []
    for tr, te in groups_splits:
        w = min(W, key=lambda w: np.abs(blend(w)[tr] - ly[tr]).mean()); chosen.append(w)
        p[te] = blend(w)[te]
    return p, chosen
outl = oof["outlet_id"].to_numpy(); uo, inv = np.unique(outl, return_inverse=True)
prod = [(np.where(oof["fold"] != i)[0], np.where(oof["fold"] == i)[0]) for i in sorted(oof["fold"].unique())]
p, chosen = nested(prod)
err = np.abs(p - ly); d = err.mean() - base.mean()
fold_d = [err[te].mean() - base[te].mean() for _, te in prod]
rng = np.random.default_rng(config.SEED)
diff_o, cnt_o = np.bincount(inv, err - base), np.bincount(inv)
bs = [diff_o[s].sum() / cnt_o[s].sum() for s in (rng.integers(0, len(uo), len(uo)) for _ in range(2000))]
lo, hi = np.quantile(bs, [0.025, 0.975])
wins = 0
for r in range(20):
    g = rng.permutation(len(uo))[inv]
    p3, _ = nested(list(GroupKFold(5).split(ly, ly, groups=g)))
    wins += np.abs(p3 - ly).mean() < base.mean()
acc = hi < 0 and sum(x < 0 for x in fold_d) >= 4 and wins >= 18
print(f"nested weight: chosen {chosen}  Δ={d:+.4f} CI[{lo:+.4f}; {hi:+.4f}] folds<0 {sum(x < 0 for x in fold_d)}/5 random<0 {wins}/20 -> {'ACCEPT' if acc else 'reject'}")
