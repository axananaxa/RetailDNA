"""v1.4 caches (run after prep.py and prep_nb.py):

1. cache_v14.pkl - cache_nb.pkl + v14 features (EB, reorder, pet, semantics) on the grid (cutoff 2026-11) and on every
   backtest row at its own cutoff.
2. masks.pkl - masked-pair sets. Stocked pairs (>= 2 shipments up to 2026-11) are split at random (seed 42) into 10 masks
   of 3 % each. For mask k ALL lines of its pairs (shipments and returns) are removed from the clean history, then
   History, every grid feature (incl. peer and v14 features) is rebuilt - the pair looks exactly like a never-placed one.
   Targets come from the full history and are NOT the official target:
     y_q   = units per month since the first shipment (steady-state rate of a pair the rep chose to place - selection-biased)
     y_23  = mean units in months 2-3 after the first shipment, only for pairs first shipped in 2026-01..2026-09
             (closest to the official definition; still rep-selected)
   For masks 0-4 the backtest is rebuilt on the masked history too (bt rows never contain a masked pair, and no bt
   feature sees it) - used for the masked-pair evaluation of v1.1 / v1.3 (e12.py).
"""
import pickle, sys, time
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parents[2]))
import numpy as np, pandas as pd
from ml import config
from ml.features.history import build_history
from ml.features.pair_features import build_grid_features
from ml.models.forecaster import build_backtest
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))
from v14_features import all_v14

E = config.ARTIFACTS / "experiments"
C = pickle.load(open(E / "cache_nb.pkl", "rb"))
raw, clean, grid, bt = C["raw"], C["clean"], C["grid"], C["bt"]
t = time.time()

# ---- 1. v14 features on grid and backtest ------------------------------------------------------------
parts = []
for cut in sorted(bt["cut"].unique()):
    f = all_v14(build_history(clean, raw.outlets, raw.skus, cutoff_month=cut)); f["cut"] = cut; parts.append(f)
v14b = pd.concat(parts)
cols = [c for c in v14b.columns if c not in ("outlet_id", "sku_id", "cut")]
bt = bt.drop(columns=[c for c in cols if c in bt]).merge(v14b, on=["cut", "outlet_id", "sku_id"], how="left")
h_full = build_history(clean, raw.outlets, raw.skus)
grid = grid.drop(columns=[c for c in cols if c in grid]).merge(all_v14(h_full), on=["outlet_id", "sku_id"], how="left")
C2 = dict(C); C2["grid"], C2["bt"] = grid, bt; C2["v14_cols"] = cols
pickle.dump(C2, open(E / "cache_v14.pkl", "wb"))
print(f"v14 features: {len(cols)} columns, grid nulls {grid[cols].isna().mean().round(2).to_dict()}  [{time.time()-t:.0f}s]", flush=True)

# ---- 2. masked pairs ------------------------------------------------------------------------------------
P = h_full.pairs
stk = P[P["n_ship"] >= 2][["outlet_id", "sku_id", "q", "first"]].reset_index(drop=True)
rng = np.random.default_rng(config.SEED)
perm = rng.permutation(len(stk))
n_mask = int(0.03 * len(stk))
mp = h_full.monthly_pair
stk["fm"] = stk["first"].dt.strftime("%Y-%m")
masks, bts = [], {}
for k in range(10):
    M = stk.iloc[perm[k * n_mask:(k + 1) * n_mask]].copy()
    key = set(zip(M["outlet_id"], M["sku_id"]))
    keep = ~pd.Series(list(zip(clean["outlet_id"], clean["sku_id"]))).isin(key).to_numpy()
    ck = clean[keep]
    hk = build_history(ck, raw.outlets, raw.skus)
    gk = build_grid_features(hk); gk.attrs.pop("item_sim", None)
    gk = gk.merge(all_v14(hk), on=["outlet_id", "sku_id"], how="left")
    # targets from the FULL history
    M["y_q"] = M["q"]
    fmi = M["first"].dt.year * 12 + M["first"].dt.month
    m2 = mp.merge(M[["outlet_id", "sku_id"]].assign(fmi=fmi.to_numpy()), on=["outlet_id", "sku_id"])
    m2 = m2[(m2["mi"] - m2["fmi"]).isin([1, 2])]
    y23 = m2.groupby(["outlet_id", "sku_id"])["units"].sum().clip(lower=0) / 2
    intro = M["fm"].between("2026-01", "2026-09")
    M["y_23"] = np.where(intro, M.set_index(["outlet_id", "sku_id"]).index.map(y23).fillna(0.0), np.nan)
    rows = M[["outlet_id", "sku_id", "y_q", "y_23", "fm"]].merge(gk, on=["outlet_id", "sku_id"], how="left")
    rows["mask"] = k
    masks.append(rows)
    if k < 5:
        bts[k] = dict(grid=gk, bt=build_backtest(ck, raw.outlets, raw.skus))
    print(f"mask {k}: {len(M)} pairs removed ({len(clean) - len(ck)} lines), intro-type {int(intro.sum())}  [{time.time()-t:.0f}s]", flush=True)
pickle.dump(dict(rows=pd.concat(masks, ignore_index=True), eval=bts), open(E / "masks.pkl", "wb"))
print("done", round(time.time() - t))
