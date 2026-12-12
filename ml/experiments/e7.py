from harness import *
from ml.segmentation import categories as seg
from ml.features.history import build_history
from ml.features.pair_features import build_grid_features
from ml.models.forecaster import Forecaster, build_backtest
clean = C["clean"]
ref = np.load("ref_oof.npy")
fc = Forecaster(seeds=2); r1 = fc.fit_predict(raw.val, grid, bt, C["base_val"]); g1 = r1.grid
g1["potential"] = seg.potential_estimate(g1)
vv = v[["outlet_id","sku_id","y","type","group","is_key_account","naive","knn_lq","skut_lq","oe"]].copy(); vv["sku_id"]=vv["sku_id"].astype(str)
vv["pot_oof"] = np.expm1(ref)
gg = g1.copy()
gg["naive_u"] = np.expm1(gg["naive"].fillna(gg["skut_lq"])); vv["naive_u"]=np.expm1(vv["naive"].fillna(vv["skut_lq"]))
gg["knn_u"] = np.expm1(gg["knn_lq"].fillna(gg["skut_lq"])); vv["knn_u"]=np.expm1(vv["knn_lq"].fillna(vv["skut_lq"]))
gg["blend_u"] = np.expm1(0.7*gg["pred_log"]+0.3*gg["knn_lq"].fillna(gg["skut_lq"])); vv["blend_u"]=np.expm1(0.7*ref+0.3*vv["knn_lq"].fillna(vv["skut_lq"]))
rows=[]
for k in (3,4,5,6):
    row={"k":k}
    for name,(gcol,vcol) in {"forecast (current)":("pred_units","pot_oof"),"type x scale":("naive_u","naive_u"),
                              "similar outlets (KNN affinity)":("knn_u","knn_u"),"0.7 forecast + 0.3 affinity":("blend_u","blend_u")}.items():
        th = seg.thresholds(gg, gcol, k); vv["c"] = seg.assign(vv, vv[vcol], th, k)
        row[name] = round(seg.s2_proxy(vv, "c"), 4)
    rows.append(row)
vv["ct"]=np.where(vv.is_key_account==1,"KA",vv.type.astype(str))
print(pd.DataFrame(rows).to_string()); print("type categories (starter):", round(seg.s2_proxy(vv,"ct"),4))
# stability by k: recompute without last month
h2 = build_history(clean, raw.outlets, raw.skus, cutoff_month="2026-10"); g2 = build_grid_features(h2); g2.attrs.pop("item_sim",None); g2["baseline_pred"]=0.0
bt2 = build_backtest(clean[clean["month"]<="2026-10"], raw.outlets, raw.skus)
g2 = Forecaster(seeds=2).fit_predict(raw.val, g2, bt2, C["base_val"]).grid; g2["potential"]=seg.potential_estimate(g2)
m = g1[["outlet_id","sku_id","potential","pred_units","is_key_account","stocked","is_new"]].merge(g2[["outlet_id","sku_id","potential","pred_units"]], on=["outlet_id","sku_id"], suffixes=("","_p"))
for k in (3,4,5,6):
    a = seg.assign(m, m["potential"], seg.thresholds(g1,"pred_units",k), k); b = seg.assign(m, m["potential_p"], seg.thresholds(g2,"pred_units",k), k)
    nk = a!="KA"; lv={c:i for i,c in enumerate(seg.LETTERS)}
    j = np.abs(pd.Series(a[nk]).map(lv).to_numpy()-pd.Series(b[nk]).map(lv).to_numpy())
    print(f"k={k}: changed {np.mean(j>0):.3f}, by 2+ levels {np.mean(j>1):.3f}, new outlets {np.mean(j[m.is_new.to_numpy()[nk]==1]>0):.3f}")
