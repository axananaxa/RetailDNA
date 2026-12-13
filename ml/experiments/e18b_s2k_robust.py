"""E18b (v1.5): robustness of k = 6 vs k = 5 under the large-cell S2 proxy.

Checks (fixed before running):
  R1 per product group and per SKU: share where k = 6 has lower error than k = 5
  R2 potential source: OOF predictions of hybrid LightGBM and of CatBoost instead of the ensemble
     (imitates cross-machine numeric differences, e.g. Akberen's x86 vs Kanat's arm64 run)
  R3 model-free check: group×category LOO medians of val actuals (no model predictions in the cell medians)
  R4 leakage: cell medians exclude val pairs; val pairs use OOF potentials; SKU scale alignment is leave-one-out.
Decision: keep k = 6 if it wins pooled under R2 for every source, R3 agrees, and ≥ 60 % of SKUs prefer it.
"""
import sys
from pathlib import Path
import numpy as np, pandas as pd
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from ml import config
from ml.segmentation import categories as seg

base = pd.read_parquet(config.ARTIFACTS / "pairs.parquet")
base["is_key_account"] = (base["category"] == "KA").astype(int)
oof = pd.read_parquet(config.ARTIFACTS / "experiments" / "e16_oof.parquet")
rng = np.random.default_rng(config.SEED)

def run(src):
    g = base.merge(oof[["outlet_id", "sku_id", src]], on=["outlet_id", "sku_id"], how="left")
    m = g["is_val"] & g[src].notna()
    g.loc[m, "potential"] = g.loc[m, src]; g.loc[m, "pred_units"] = g.loc[m, src]
    v = g[g["is_val"]].rename(columns={"val_actual": "y"}).reset_index(drop=True)
    ly = np.log1p(v["y"].to_numpy()); errs = {}
    for k in (5, 6):
        th = seg.thresholds(g, "pred_units", k)
        g[f"c{k}"] = seg.assign(g, g["potential"], th, k); v[f"c{k}"] = g.loc[g["is_val"], f"c{k}"].to_numpy()
        keys = set(zip(v["outlet_id"], v["sku_id"]))
        nv = ~g["is_val"]
        med = g[nv].assign(lp=np.log1p(g.loc[nv, "potential"])).groupby(["sku_id", f"c{k}"], observed=True)["lp"].median()
        mm = np.log1p(np.array([np.expm1(med[(s, c)]) for s, c in zip(v["sku_id"], v[f"c{k}"])]))
        r = ly - mm; sku = v["sku_id"].astype(str).to_numpy(); adj = np.zeros(len(v))
        for s in np.unique(sku):
            idx = np.where(sku == s)[0]
            for i in idx:
                o = idx[idx != i]; adj[i] = np.median(r[o])
        errs[k] = np.abs(mm + adj - ly)
    return v, errs

for src in ("pred_ensemble_v13", "pred_hybrid_lgbm", "pred_catboost"):
    v, e = run(src)
    d = e[6] - e[5]
    uo, inv = np.unique(v["outlet_id"], return_inverse=True); cnt = np.bincount(inv); dd = np.bincount(inv, d)
    bs = [dd[s].sum() / cnt[s].sum() for s in (rng.integers(0, len(uo), len(uo)) for _ in range(2000))]
    grp = v.groupby("group").apply(lambda x: float((e[6][x.index] - e[5][x.index]).mean()), include_groups=False)
    sk = v.groupby("sku_id").apply(lambda x: float((e[6][x.index] - e[5][x.index]).mean()), include_groups=False)
    print(f"{src:18s} k6−k5 {d.mean():+.4f} CI[{np.quantile(bs,.025):+.4f}; {np.quantile(bs,.975):+.4f}] "
          f"groups k6 better {int((grp < 0).sum())}/{len(grp)} SKUs {int((sk < 0).sum())}/{len(sk)} ({(sk < 0).mean():.0%})")
