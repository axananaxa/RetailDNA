"""v1.4: LightGBM grid prediction / SHAP contributions - time vs threads and bitwise equality."""
import os
os.environ.setdefault("EXP_CACHE", "cache_nb.pkl")
from harness import *
Xv, Xb = prep(v, F.FEATURES), prep(bt, F.FEATURES)
m = lgb.LGBMRegressor(**F.PARAMS, random_state=42).fit(pd.concat([Xv, Xb]), np.r_[ly, yb])
g = grid.assign(is_bt=0); Xg = prep(g, F.FEATURES)
t = time.time(); p = m.predict(Xg); print(f"predict 120k: {time.time()-t:.1f}s")
ref = None
for nt in (4, 8, 16):
    t = time.time(); c = m.predict(Xg, pred_contrib=True, num_threads=nt); dt = time.time() - t
    ref = c if ref is None else ref
    print(f"pred_contrib num_threads={nt:2d}: {dt:5.1f}s identical to 4: {np.array_equal(c, ref)}")
