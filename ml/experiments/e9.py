"""v1.2: S2 and S3 comparison of a candidate OOF forecast (from e8.pkl) against the reference.

Run after e8: EXP_CACHE=cache_nb.pkl python ml/experiments/e9.py nb_all ens_nb
(after e11: E9_PKL=e11.pkl E9_REF=lgb ... e9.py cat ens route_new)
S3: production strategy (EV > 0, p >= 0.5, top-15 per rep) with each model's own OOF residual scenarios.
S2: categories k=6 from per-SKU quantiles of each model's val OOF; LOO median proxy (same procedure for both).
"""
import os, sys
os.environ.setdefault("EXP_CACHE", "cache_nb.pkl")
from harness import *
from ml.segmentation import categories as seg
R = pickle.load(open(os.environ.get("E9_PKL", "e8.pkl"), "rb"))
REF = os.environ.get("E9_REF", "ref")
price = v["price_kzt"].to_numpy(float); mp = v["min_pack"].to_numpy(float); y = v["y"].to_numpy()
rep_id = v["outlet_id"].map(raw.outlets.set_index("outlet_id")["rep_id"]).astype(str).to_numpy()
succ = 2 * y >= mp
U1 = np.where(succ, y * price, -mp * price); U2 = np.where(succ, 2 * y * price, -mp * price)

def s3(pl, K=15):
    res = ly - pl; P, EV = np.zeros(len(v)), np.zeros(len(v))
    for tr, te in folds:
        for g in np.unique(grp[te]):
            ii = te[grp[te] == g]; r = res[tr][grp[tr] == g]
            Y = np.expm1(pl[ii, None] + r[None, :]).clip(0); s = 2 * Y >= mp[ii, None]
            P[ii] = s.mean(1); EV[ii] = np.where(s, Y * price[ii, None], -mp[ii, None] * price[ii, None]).mean(1)
    sel = []
    for rr in np.unique(rep_id):
        ii = np.where((rep_id == rr) & (EV > 0) & (P >= 0.5))[0]; sel.extend(ii[np.argsort(-EV[ii])][:K])
    sel = np.array(sel, int)
    return U1[sel].sum() / 1e6, U2[sel].sum() / 1e6, succ[sel].mean(), set(sel)

def s2(pl, k=6):
    vv = v[["outlet_id", "sku_id", "y", "group", "is_key_account"]].copy(); vv["sku_id"] = vv["sku_id"].astype(str)
    vv["pu"] = np.expm1(pl); vv["stocked"] = False
    vv["c"] = seg.assign(vv, vv["pu"], seg.thresholds(vv, "pu", k), k)
    return seg.s2_proxy(vv, "c")

base = s3(R[REF])
print(f"{REF:10s} S1={np.mean(np.abs(R[REF]-ly)):.4f} S3 U1={base[0]:.2f}M U2={base[1]:.2f}M success={base[2]:.3f} S2proxy(k6)={s2(R[REF]):.4f}")
for key in sys.argv[1:]:
    r = s3(R[key])
    print(f"{key:10s} S1={np.mean(np.abs(R[key]-ly)):.4f} S3 U1={r[0]:.2f}M U2={r[1]:.2f}M success={r[2]:.3f} "
          f"S2proxy(k6)={s2(R[key]):.4f} top15 Jaccard vs ref={len(r[3]&base[3])/len(r[3]|base[3]):.3f}")
