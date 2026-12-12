from harness import *
ref = np.load("ref_oof.npy"); p2 = np.load("p_l2.npy")
def paired(a, b, name):
    ea, eb = np.abs(a-ly), np.abs(b-ly)
    fd = [round(float(eb[te].mean()-ea[te].mean()),4) for _,te in folds]
    rng = np.random.default_rng(42); og = v["outlet_id"].astype(str).to_numpy(); uo = np.unique(og)
    idx = {o: np.where(og==o)[0] for o in uo}; d = eb-ea; bs=[]
    for _ in range(1000):
        s = rng.choice(uo, len(uo)); ii = np.concatenate([idx[o] for o in s]); bs.append(d[ii].mean())
    print(f"{name}: delta={d.mean():+.4f} per-fold {fd} 95% CI (outlet bootstrap) [{np.percentile(bs,2.5):+.4f},{np.percentile(bs,97.5):+.4f}]")
paired(ref, (ref+p2)/2, "avg huber+L2 vs ref")
paired(ref, np.load("p_hz3.npy"), "bt horizon3 vs ref(3s)")
# SKU as categorical feature
v["sku_cat"]=v["sku_id"].astype(str); bt["sku_cat"]=bt["sku_id"].astype(str); levels["sku_cat"]=sorted(set(v.sku_cat)|set(bt.sku_cat))
F.MODEL_CATS.append("sku_cat")
ps = lgb_oof(seeds=3, feats=F.FEATURES+["sku_cat"]); rep("+ sku_id categorical", ps); paired(ref, ps, "sku cat vs ref")
F.MODEL_CATS.remove("sku_cat")
# nested per-SKU and per-group shrunk shift
sku = v["sku_id"].astype(str).to_numpy()
Xv, Xb = prep(v, F.FEATURES), prep(bt, F.FEATURES)
adj_s, adj_g = ref.copy(), ref.copy()
for tr, te in folds:
    inner = np.zeros(len(tr)); trv = v.iloc[tr]
    for itr, ite in GroupKFold(4).split(trv, ly[tr], trv["outlet_id"]):
        X = pd.concat([Xv.iloc[tr[itr]], Xb]); Y = np.r_[ly[tr[itr]], yb]; W = np.r_[np.ones(len(itr)), np.full(len(Xb),0.1)]
        inner[ite] = np.mean([lgb.LGBMRegressor(**F.PARAMS, random_state=42+s).fit(X,Y,sample_weight=W).predict(Xv.iloc[tr[ite]]) for s in range(2)],0)
    r = ly[tr]-inner
    for key, arr, k0, out in ((sku, sku, 20, adj_s), (grp, grp, 50, adj_g)):
        df = pd.DataFrame({"k": arr[tr], "r": r}).groupby("k")["r"].agg(["median","size"])
        sh = df["median"]*df["size"]/(df["size"]+k0)
        out[te] = ref[te] + pd.Series(arr[te]).map(sh).fillna(0).to_numpy()
rep("nested per-SKU shrunk shift", adj_s); paired(ref, adj_s, "per-SKU shift vs ref")
rep("nested per-group shrunk shift", adj_g); paired(ref, adj_g, "per-group shift vs ref")
