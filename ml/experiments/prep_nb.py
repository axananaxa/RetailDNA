"""v1.2: add peer-demand features (ml/features/neighbor_features.py) to the cached grid and backtest.

Each backtest row gets the features computed at its own cutoff (History up to `cut`), the grid at 2026-11.
"""
import pickle, sys, time
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parents[2]))
from ml import config
from ml.features.history import build_history
from ml.experiments.neighbor_features import neighbor_features, NEIGHBOR_FEATURES
P = config.ARTIFACTS / "experiments" / "cache.pkl"
C = pickle.load(open(P, "rb"))
raw, clean, grid, bt = C["raw"], C["clean"], C["grid"], C["bt"]
t = time.time()
parts = []
for cut in sorted(bt["cut"].unique()):
    h = build_history(clean, raw.outlets, raw.skus, cutoff_month=cut)
    nf = neighbor_features(h); nf["cut"] = cut; parts.append(nf)
    print(cut, round(time.time() - t), flush=True)
import pandas as pd
nfb = pd.concat(parts)
bt = bt.drop(columns=[c for c in NEIGHBOR_FEATURES if c in bt]).merge(nfb, on=["cut", "outlet_id", "sku_id"], how="left")
h = build_history(clean, raw.outlets, raw.skus)
nf = neighbor_features(h)
grid = grid.drop(columns=[c for c in NEIGHBOR_FEATURES if c in grid]).merge(nf, on=["outlet_id", "sku_id"], how="left")
C["grid"], C["bt"] = grid, bt
pickle.dump(C, open(config.ARTIFACTS / "experiments" / "cache_nb.pkl", "wb"))
print("done", round(time.time() - t), grid[NEIGHBOR_FEATURES].describe().T.round(3).to_string(), sep="\n")
print("bt nulls", bt[NEIGHBOR_FEATURES].isna().mean().round(3).to_dict())
