from harness import *
p = np.load("ref_oof.npy"); res = ly - p
v["res"]=res; v["p"]=p; v["zero"]=v["y"]==0
v["ka"]=v["type"].astype(str)
print("zero share by group:", v.groupby("group",observed=True)["zero"].mean().round(3).to_dict())
print("median residual by group:", v.groupby("group",observed=True)["res"].median().round(3).to_dict())
print("median residual by type:", v.groupby("type",observed=True)["res"].agg(["median","count"]).round(3).to_dict())
pf = v[v.group.astype(str).str.startswith("Корма")]
print("pet food: n", len(pf), "zeros", pf.zero.sum(), "n_group_stocked==0:", (pf.n_group_stocked==0).sum(),
      "zero share when group new:", pf[pf.n_group_stocked==0].zero.mean().round(3), "when group stocked:", pf[pf.n_group_stocked>0].zero.mean().round(3))
print("pet food abs err zeros vs nonzero:", pf.groupby("zero")["res"].apply(lambda r: r.abs().mean()).round(3).to_dict())
print("pet food pred units for zeros quantiles", np.expm1(pf[pf.zero].p).quantile([.25,.5,.75]).round(2).to_dict())
# tail: by predicted size relative to min_pack
v["ratio_pack"] = 2*np.expm1(p)/v["min_pack"]
v["succ"] = 2*v["y"]>=v["min_pack"]
b = pd.cut(v.ratio_pack,[0,0.5,1,2,4,8,1e9])
print(v.groupby(b,observed=True).agg(n=("y","size"), succ=("succ","mean"), zero=("zero","mean"),
      pred=("p",lambda x: np.expm1(x).sum()), act=("y","sum")).assign(pa=lambda d: (d.pred/d.act).round(2)))
# big preds by type
big = v[v.ratio_pack>=4]
print("big-pred val pairs by type:", big.type.value_counts().to_dict())
print("big-pred val: success", big.succ.mean().round(3), "zero", big.zero.mean().round(3))
# Backtest: chain introductions
bt_ = bt.copy(); bt_["ka"]=bt_.type.astype(str)=="сеть"
print("bt rows by type:", bt_.type.value_counts().to_dict())
print("bt success (2y>=min_pack) by type:", (bt_.assign(s=2*bt_.y>=bt_.min_pack).groupby("type",observed=True)["s"].mean().round(3).to_dict()))
print("bt zero share by type:", (bt_.assign(z=bt_.y==0).groupby("type",observed=True)["z"].mean().round(3).to_dict()))
