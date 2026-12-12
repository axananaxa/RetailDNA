from harness import *
y = v["y"].to_numpy()
print("val y: share integer", np.mean(np.isclose(y, np.round(y))), "share multiple of min_pack/2", np.mean(np.isclose((2*y) % v["min_pack"].to_numpy(), 0)))
print("val y sample", y[:15])
print("bt y share multiple of min_pack/2", np.mean(np.isclose((2*bt["y"].to_numpy()) % bt["min_pack"].to_numpy(), 0)))
# Outlet-grouped CV over val + bt: honest OOF for historical introductions by type
og = np.r_[v["outlet_id"].astype(str).to_numpy(), bt["outlet_id"].astype(str).to_numpy()]
Xv, Xb = prep(v, F.FEATURES), prep(bt, F.FEATURES)
Xall = pd.concat([Xv, Xb]); Yall = np.r_[ly, yb]; W = np.r_[np.ones(len(Xv)), np.full(len(Xb), 0.1)]
pb = np.zeros(len(Xall))
for tr, te in GroupKFold(5).split(Xall, Yall, og):
    ps=[]
    for s in range(2):
        m = lgb.LGBMRegressor(**F.PARAMS, random_state=42+s).fit(Xall.iloc[tr], Yall[tr], sample_weight=W[tr]); ps.append(m.predict(Xall.iloc[te]))
    pb[te] = np.mean(ps,0)
nv = len(Xv)
print("val OOF under outlet-grouped CV incl. bt:", score(np.expm1(pb[:nv]), v["y"])["logmae"])
b = bt.assign(p=np.expm1(pb[nv:]).clip(0))
out = b.groupby("type",observed=True).apply(lambda d: pd.Series({"n":len(d),"logmae":np.mean(np.abs(np.log1p(d.p)-np.log1p(d.y))),
     "pred_act":d.p.sum()/d.y.sum(), "med_res":np.median(np.log1p(d.y)-np.log1p(d.p))}), include_groups=False).round(3)
print("backtest introductions, OOF by outlet type (is_bt=1 scale):"); print(out)
# large predictions in bt
b["ratio_pack"]=2*b.p/b.min_pack; b["succ"]=2*b.y>=b.min_pack
print(b.groupby(pd.cut(b.ratio_pack,[0,1,2,4,8,1e9]),observed=True).agg(n=("y","size"),succ=("succ","mean"),pa=("p","sum")).assign(act=b.groupby(pd.cut(b.ratio_pack,[0,1,2,4,8,1e9]),observed=True)["y"].sum()))
kv = v[v.type.astype(str)=="сеть"]
print("KA val pairs: y", kv.y.round(1).tolist(), "\n pred", np.expm1(np.load("ref_oof.npy")[kv.index]).round(1).tolist())
