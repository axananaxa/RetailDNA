"""E18 (v1.5): is the choice of k (3..6 categories) driven by small-cell noise of the S2 proxy?

Official S2: pair prediction = median TRUE potential of its category (cells of ~hundreds of pairs, no sampling noise).
Pipeline proxy: leave-one-out median of val actuals in SKU×category cells (~50/k val pairs per SKU) -> noisy for large k.
Pre-registered comparison (no tuning): for k = 3..6 compute
  P0  pipeline proxy (SKU×cat LOO, fallback group×cat)
  P1  group×cat LOO medians of val actuals (cells 400/k)
  P2  "large-cell" proxy: pair prediction = median of the model's OOF-free potential estimate over ALL grid pairs of its
      SKU×category (what the jury does with true potential), scored against val actuals; bias-free by construction of
      ranking: a common scale factor per SKU is removed by matching the SKU median of val actuals (estimated LOO by outlet fold).
Decision rule: switch k only if P1 and P2 agree on the same k and that k beats the current choice on both.
"""
import sys
from pathlib import Path
import numpy as np, pandas as pd
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from ml import config
from ml.segmentation import categories as seg

g = pd.read_parquet(config.ARTIFACTS / "pairs.parquet")
g["is_key_account"] = (g["category"] == "KA").astype(int)
# val pairs: the final model was trained on them -> use the honest OOF prediction (as pipeline.py does with pot_oof)
oof = pd.read_parquet(config.ARTIFACTS / "experiments" / "e16_oof.parquet")[["outlet_id", "sku_id", "pred_ensemble_v13"]]
g = g.merge(oof, on=["outlet_id", "sku_id"], how="left")
m_val = g["is_val"] & g["pred_ensemble_v13"].notna()
g.loc[m_val, "potential"] = g.loc[m_val, "pred_ensemble_v13"]
g.loc[m_val, "pred_units"] = g.loc[m_val, "pred_ensemble_v13"]
print("val pairs with OOF potential:", int(m_val.sum()))
for k in (3, 4, 5, 6):
    th = seg.thresholds(g, "pred_units", k)
    g[f"cat{k}"] = seg.assign(g, g["potential"], th, k)
v = g[g["is_val"]].rename(columns={"val_actual": "y"}).reset_index(drop=True)
ly = np.log1p(v["y"].to_numpy())

def loo(keys):
    keys = np.asarray(keys); e = np.zeros(len(v))
    for kk in np.unique(keys):
        idx = np.where(keys == kk)[0]
        for i in idx:
            o = idx[idx != i]
            e[i] = abs((np.median(ly[o]) if len(o) else np.median(ly)) - ly[i])
    return e.mean()

rows = []; ERR = {}
for k in (3, 4, 5, 6):
    c = v[f"cat{k}"].astype(str)
    p0 = seg.s2_proxy(v, f"cat{k}")
    p1 = loo(v["group"].astype(str) + "|" + c)
    # P2: category medians from the whole grid (large cells), per-SKU scale aligned to val actuals (LOO over pairs)
    med = g.groupby(["sku_id", f"cat{k}"], observed=True)["potential"].median()
    m = np.log1p(np.array([med[(s, cc)] for s, cc in zip(v["sku_id"], v[f"cat{k}"])]))
    resid = ly - m
    sku = v["sku_id"].astype(str).to_numpy(); adj = np.zeros(len(v))
    for s in np.unique(sku):
        idx = np.where(sku == s)[0]
        for i in idx:
            o = idx[idx != i]; adj[i] = np.median(resid[o]) if len(o) else 0.0
    e2 = np.abs(m + adj - ly); p2 = float(e2.mean()); ERR[k] = e2
    rows.append({"k": k, "P0_pipeline": round(p0, 4), "P1_group_cells": round(p1, 4), "P2_large_cells": round(p2, 4),
                 "val_pairs_per_sku_cell": round(len(v) / v["sku_id"].nunique() / k, 1)})
print(pd.DataFrame(rows).to_string(index=False))

# paired outlet bootstrap of P2: k=6 vs k=5 and k=6 vs k=4
rng = np.random.default_rng(config.SEED)
uo, inv = np.unique(v["outlet_id"].to_numpy(), return_inverse=True); cnt = np.bincount(inv)
for a, b in ((6, 5), (6, 4), (5, 4)):
    d = np.bincount(inv, ERR[a] - ERR[b])
    bs = [d[s_].sum() / cnt[s_].sum() for s_ in (rng.integers(0, len(uo), len(uo)) for _ in range(2000))]
    print(f"P2 k={a} − k={b}: {float((ERR[a] - ERR[b]).mean()):+.4f}  95% CI [{np.quantile(bs, .025):+.4f}; {np.quantile(bs, .975):+.4f}]")
