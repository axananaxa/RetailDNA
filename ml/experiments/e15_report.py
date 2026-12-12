"""Evaluation of e15.pkl against the pre-registered criteria in e15.py (no training).
Run: cd ml/experiments; EXP_CACHE=cache_v14.pkl python e15_report.py
"""
import os
os.environ.setdefault("EXP_CACHE", "cache_v14.pkl")
from harness import *
from ml.segmentation import categories as seg

R = pickle.load(open("e15.pkl", "rb"))
cfgs = sorted({c for c, _ in R}, key=lambda c: ["PROD", "C1", "C2", "C3"].index(c))
outl = v["outlet_id"].to_numpy(); is_new = v["is_new"].to_numpy() == 1
pet = np.array([g.startswith("Корм") for g in grp])
price = v["price_kzt"].to_numpy(float); mp = v["min_pack"].to_numpy(float); y = v["y"].to_numpy()
rep_id = v["outlet_id"].map(raw.outlets.set_index("outlet_id")["rep_id"]).astype(str).to_numpy()
succ = 2 * y >= mp; U1 = np.where(succ, y * price, -mp * price)
G = pd.read_parquet(config.ARTIFACTS / "pairs.parquet", columns=["outlet_id", "sku_id", "pred_units", "stocked"])
G["sku_id"] = G["sku_id"].astype(str)
G["is_key_account"] = G["outlet_id"].map(raw.outlets.set_index("outlet_id")["is_key_account"]).to_numpy()
TH6 = seg.thresholds(G, "pred_units", 6)

def boot(d, n=2000, seed=42):
    rng = np.random.default_rng(seed); ug = np.unique(outl); ix = {g: np.where(outl == g)[0] for g in ug}
    return np.array([d[np.concatenate([ix[g] for g in rng.choice(ug, len(ug))])].mean() for _ in range(n)])

def s3(p, fo):
    r_ = ly - p; Pp, EV = np.zeros(len(v)), np.zeros(len(v))
    for tr, te in fo:
        for g in np.unique(grp[te]):
            ii = te[grp[te] == g]; rr_ = r_[tr][grp[tr] == g]
            Yy = np.expm1(p[ii, None] + rr_[None, :]).clip(0); s = 2 * Yy >= mp[ii, None]
            Pp[ii] = s.mean(1); EV[ii] = np.where(s, Yy * price[ii, None], -mp[ii, None] * price[ii, None]).mean(1)
    ok = (EV > 0) & (Pp >= 0.5); out = {"brier": np.mean((Pp - succ) ** 2)}
    for K in (5, 10, 15):
        sel = []
        for r in np.unique(rep_id):
            ii = np.where((rep_id == r) & ok)[0]; sel.extend(ii[np.argsort(-EV[ii])][:K])
        sel = np.array(sel, int)
        out[f"P@{K}"] = succ[sel].mean(); out[f"n{K}"] = len(sel); out[f"util{K}"] = U1[sel].sum() / 1e6
        out[f"frozen{K}"] = (mp[sel] * price[sel])[~succ[sel]].sum() / 1e6
    return out

def s2(p):
    vv = v[["sku_id", "group", "is_key_account", "y"]].copy(); vv["sku_id"] = vv["sku_id"].astype(str)
    vv["c6"] = seg.assign(vv, pd.Series(np.expm1(p).clip(0)), TH6, 6); return seg.s2_proxy(vv, "c6")

print("main split, full production config")
rows = []
for c in cfgs:
    o = R[(c, 0)]; p = o["p"]; ae = np.abs(p - ly); sc = score(np.expm1(p).clip(0), v["y"]); m3 = s3(p, o["folds"])
    rows.append(dict(config=c, S1_logmae=ae.mean(), WAPE=sc["wape"], within30=sc["within30"], new=ae[is_new].mean(),
                     established=ae[~is_new].mean(), pet=ae[pet].mean(), S2_k6=s2(p), **m3, sec=o["sec"]))
T = pd.DataFrame(rows).set_index("config")
pd.set_option("display.width", 250)
print(T.round(4).to_string())

print("\nacceptance (vs PROD)")
pvals = {}
for c in [c for c in cfgs if c != "PROD"]:
    d0 = np.abs(R[(c, 0)]["p"] - ly) - np.abs(R[("PROD", 0)]["p"] - ly); b0 = boot(d0)
    ds = [np.abs(R[(c, s)]["p"] - ly) - np.abs(R[("PROD", s)]["p"] - ly) for s in (1, 2, 3)]
    dp = np.mean(ds, axis=0); bp = boot(dp); pvals[c] = float(np.mean(bp >= 0))
    fw = [sum(d[te].mean() < 0 for _, te in R[(c, s)]["folds"]) for s, d in zip((0, 1, 2, 3), [d0] + ds)]
    print(f"  {c}: main {d0.mean():+.4f} CI95 [{np.percentile(b0,2.5):+.4f},{np.percentile(b0,97.5):+.4f}] folds {fw[0]}/5 | "
          f"splits {' '.join(f'{d.mean():+.4f}' for d in ds)} (folds {fw[1:]}) | pooled {dp.mean():+.4f} "
          f"CI95 [{np.percentile(bp,2.5):+.4f},{np.percentile(bp,97.5):+.4f}] one-sided p {pvals[c]:.4f} | "
          f"new {dp[is_new].mean():+.4f} pet {dp[pet].mean():+.4f} | weights {R[(c,0)]['w']}")
# Holm over the candidates actually tested
order = sorted(pvals, key=pvals.get); k = len(order); holm = {}
for i, c in enumerate(order):
    holm[c] = min(1.0, max([pvals[x] * (k - j) for j, x in enumerate(order[:i + 1])]))
for c in order:
    d0 = np.abs(R[(c, 0)]["p"] - ly) - np.abs(R[("PROD", 0)]["p"] - ly); b0 = boot(d0)
    ds = [np.abs(R[(c, s)]["p"] - ly) - np.abs(R[("PROD", s)]["p"] - ly) for s in (1, 2, 3)]
    dp = np.mean(ds, axis=0)
    crit = {"a main CI<0": np.percentile(b0, 97.5) < 0, "b 3/3 splits": all(d.mean() < 0 for d in ds),
            "c Holm p<0.05 & pooled<=-0.002": holm[c] < 0.05 and dp.mean() <= -0.002,
            "d S2 not worse": T.loc[c, "S2_k6"] <= T.loc["PROD", "S2_k6"],
            "e S3 >= 99%": T.loc[c, "util15"] >= 0.99 * T.loc["PROD", "util15"]}
    print(f"  {c}: Holm p {holm[c]:.4f}  " + "  ".join(f"{k_}={'PASS' if v_ else 'FAIL'}" for k_, v_ in crit.items())
          + f"  => {'ACCEPT' if all(crit.values()) else 'REJECT'}")
T.to_csv("e15_main.csv")
