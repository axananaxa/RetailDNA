"""Cache features once: grid, val-merged, backtest. Identical to pipeline."""
import os, pickle, sys, time
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parents[2]))
from ml.preprocessing.load import load_raw
from ml.preprocessing.clean import clean_shipments
from ml.features.history import build_history
from ml.features.pair_features import build_grid_features
from ml.models.baseline import OfficialBaseline
from ml.models.forecaster import build_backtest
t=time.time()
from ml import config
os.makedirs(config.ARTIFACTS / 'experiments', exist_ok=True)
raw = load_raw(None)
clean, crep = clean_shipments(raw.ship, raw.skus)
h = build_history(clean, raw.outlets, raw.skus)
grid = build_grid_features(h); grid.attrs.pop("item_sim", None)
bl = OfficialBaseline(raw.ship, raw.outlets, raw.skus)
base_val = bl.predict(raw.val)
grid["baseline_pred"] = bl.predict(grid[["outlet_id","sku_id"]].astype(str))
bt = build_backtest(clean, raw.outlets, raw.skus)
print("built", time.time()-t, len(bt))
pickle.dump(dict(raw=raw, clean=clean, grid=grid, bt=bt, base_val=base_val, h_outlets=h.outlets, h_pairs=h.pairs),
            open(str(__import__("ml.config", fromlist=["x"]).ARTIFACTS / "experiments" / "cache.pkl"),"wb"))
