from harness import *
from ml.features.history import build_history
from ml.features.pair_features import build_grid_features
from sklearn.ensemble import HistGradientBoostingRegressor
clean = C["clean"]
def build_bt(horizon):
    mp = clean.groupby(["outlet_id","sku_id","month"])["units"].sum().reset_index()
    months = sorted(clean["month"].unique())
    first = clean[~clean["is_return"]].groupby(["outlet_id","sku_id"])["month"].min().reset_index()
    rows=[]
    for ci in range(1, len(months)-1-horizon):
        cut, m0 = months[ci], months[ci+1]; tm = months[ci+2:ci+2+horizon]
        h = build_history(clean, raw.outlets, raw.skus, cutoff_month=cut); g = build_grid_features(h)
        intro = first[first["month"]==m0][["outlet_id","sku_id"]]
        yy = mp[mp["month"].isin(tm)].groupby(["outlet_id","sku_id"])["units"].sum()/horizon
        intro = intro.merge(yy.rename("y").reset_index(), on=["outlet_id","sku_id"], how="left")
        intro["y"]=intro["y"].fillna(0).clip(lower=0)
        d = intro.merge(g, on=["outlet_id","sku_id"]); d["cut"]=cut; rows.append(d)
    b = pd.concat(rows, ignore_index=True); b["is_bt"]=1; return b
ref = lgb_oof(seeds=3); rep("ref (3 seeds)", ref)
# same rows as horizon-2 but target from 3 / 4 months where available
for hz in (3, 4):
    b = build_bt(hz); print("bt rows", hz, len(b), "zero share", round((b.y==0).mean(),3))
    p = lgb_oof(seeds=3, bt_rows=b); rep(f"bt target horizon {hz} months", p)
    np.save(f"p_hz{hz}.npy", p)
nz = bt[bt.y>0]
p = lgb_oof(seeds=3, bt_rows=nz); rep("bt without zero targets", p)
p2 = lgb_oof({"objective":"regression"}, seeds=3)
rep("avg huber+L2", (ref+p2)/2)
# HistGradientBoosting (alternative GBM), same rows/weights
feats=[f for f in F.FEATURES]
def hgb_oof(loss):
    Xv, Xb = prep(v, feats), prep(bt, feats)
    p=np.zeros(len(v))
    for tr,te in folds:
        X=pd.concat([Xv.iloc[tr],Xb]); Y=np.r_[ly[tr],yb]; W=np.r_[np.ones(len(tr)),np.full(len(Xb),0.1)]
        m=HistGradientBoostingRegressor(loss=loss, learning_rate=0.05, max_iter=400, max_leaf_nodes=15, min_samples_leaf=20,
             l2_regularization=1.0, categorical_features="from_dtype", random_state=42).fit(X,Y,sample_weight=W)
        p[te]=m.predict(Xv.iloc[te])
    return p
ph = hgb_oof("squared_error"); rep("HistGB squared", ph)
rep("avg LGBM huber + HistGB", (ref+ph)/2)
np.save("p_hgb.npy", ph); np.save("p_l2.npy", p2)
