"""Shared experiment harness: identical data, features, folds as ml/models/forecaster.py."""
import pickle, sys, time, numpy as np, pandas as pd, lightgbm as lgb
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parents[2]))
from sklearn.model_selection import GroupKFold
from ml import config
from ml.evaluation.metrics import score
from ml.models import forecaster as F
import os
os.makedirs(config.ARTIFACTS / 'experiments', exist_ok=True)
os.chdir(config.ARTIFACTS / 'experiments')  # .npy/.pkl outputs land here

C = pickle.load(open(str(__import__("ml.config", fromlist=["x"]).ARTIFACTS / "experiments" / "cache.pkl"),"rb"))
raw, grid, bt = C["raw"], C["grid"], C["bt"]
levels = {c: sorted(set(grid[c].astype(str)) | set(bt[c].astype(str))) for c in F.MODEL_CATS}
v = raw.val.merge(grid, on=["outlet_id","sku_id"], how="left").rename(columns={"units_per_month":"y"})
v["is_bt"] = 0
ly = np.log1p(v["y"].to_numpy())
yb = np.log1p(bt["y"].to_numpy())
folds = list(GroupKFold(n_splits=5).split(v, ly, groups=v["outlet_id"]))
grp = v["group"].astype(str).to_numpy()

def prep(df, feats):
    X = df.copy()
    for c in F.MODEL_CATS:
        X[c] = pd.Categorical(X[c].astype(str), categories=levels[c])
    if "is_bt" not in X: X["is_bt"] = 0
    return X[feats]

def lgb_oof(params=None, feats=None, bt_w=0.1, seeds=3, bt_rows=None, target_bt=None, extra=None):
    params = {**F.PARAMS, **(params or {})}
    feats = feats or F.FEATURES
    Xv, B = prep(v, feats), (bt if bt_rows is None else bt_rows)
    Xb = prep(B, feats); yb_ = np.log1p(B["y"].to_numpy()) if target_bt is None else target_bt
    p = np.zeros(len(v))
    for tr, te in folds:
        X = pd.concat([Xv.iloc[tr], Xb]); Y = np.r_[ly[tr], yb_]
        W = np.r_[np.ones(len(tr)), np.full(len(Xb), bt_w)]
        ps = []
        for s in range(seeds):
            m = lgb.LGBMRegressor(**params, random_state=config.SEED + s).fit(X, Y, sample_weight=W)
            ps.append(m.predict(Xv.iloc[te]))
        p[te] = np.mean(ps, axis=0)
    return p   # log space

def rep(name, plog, extra=""):
    s = score(np.expm1(plog).clip(0), v["y"])
    byg = {g[:6]: round(float(np.mean(np.abs(plog[grp==g]-ly[grp==g]))),3) for g in sorted(set(grp))}
    print(f"{name:34s} logMAE={s['logmae']:.4f} WAPE={s['wape']:.3f} ±30={s['within30']:.3f} p/a={s['pred_actual']:.3f} {byg} {extra}", flush=True)
    return s
