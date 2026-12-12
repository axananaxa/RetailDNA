"""v1.4 performance audit: can training be made faster WITHOUT changing a single prediction?

Checks on the real training data (fold 0 of the production folds):
  1. CatBoost thread_count 4 (production) vs 8 vs 16: time and bitwise-identical predictions?
  2. LightGBM n_jobs 4 (production) vs 8: identical predictions?
  3. CatBoost 5 OOF folds sequential vs 5 folds in parallel processes (4 threads each, joblib/loky): identical? time?
Run: cd ml/experiments; EXP_CACHE=cache_nb.pkl python p1_perf.py
"""
import os
os.environ.setdefault("EXP_CACHE", "cache_nb.pkl")
from harness import *
from catboost import CatBoostRegressor
from joblib import Parallel, delayed

CATP = dict(F.CAT_PARAMS); Xv, Xb = prep(v, F.FEATURES), prep(bt, F.FEATURES)
for X in (Xv, Xb):
    for c in F.MODEL_CATS:
        X[c] = X[c].astype(str)
def fold_data(tr):
    return pd.concat([Xv.iloc[tr], Xb]), np.r_[ly[tr], yb], np.r_[np.ones(len(tr)), np.full(len(Xb), F.BT_WEIGHT)]
def cat_fit_predict(tr, te, threads):
    X, Y, W = fold_data(tr)
    m = CatBoostRegressor(**{**CATP, "thread_count": threads}, random_seed=config.SEED).fit(X, Y, sample_weight=W, cat_features=F.MODEL_CATS)
    return m.predict(Xv.iloc[te])

tr, te = folds[0]
ref = None
for th in (4, 8, 16):
    t = time.time(); p = cat_fit_predict(tr, te, th); dt = time.time() - t
    ref = p if ref is None else ref
    print(f"CatBoost thread_count={th:2d}: {dt:5.1f}s  identical to 4 threads: {np.array_equal(p, ref)}  max|diff| {np.max(np.abs(p - ref)):.2e}", flush=True)

Xl = prep(v, F.FEATURES); Xlb = prep(bt, F.FEATURES)
X = pd.concat([Xl.iloc[tr], Xlb]); Y = np.r_[ly[tr], yb]; W = np.r_[np.ones(len(tr)), np.full(len(Xlb), F.BT_WEIGHT)]
pl = {}
for nj in (4, 8):
    t = time.time(); pl[nj] = lgb.LGBMRegressor(**{**F.PARAMS, "n_jobs": nj}, random_state=config.SEED).fit(X, Y, sample_weight=W).predict(Xl.iloc[te])
    print(f"LightGBM n_jobs={nj}: {time.time()-t:4.1f}s", flush=True)
print(f"LightGBM n_jobs 4 vs 8 identical: {np.array_equal(pl[4], pl[8])}  max|diff| {np.max(np.abs(pl[4]-pl[8])):.2e}")

t = time.time(); seq = [cat_fit_predict(a, b, 4) for a, b in folds]; ts = time.time() - t
t = time.time(); par = Parallel(n_jobs=4, backend="loky")(delayed(cat_fit_predict)(a, b, 4) for a, b in folds); tp = time.time() - t
print(f"CatBoost 5 folds: sequential {ts:.0f}s, 4 parallel processes x 4 threads {tp:.0f}s; identical: {all(np.array_equal(a, b) for a, b in zip(seq, par))}")
