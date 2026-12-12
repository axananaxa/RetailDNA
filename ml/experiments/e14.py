"""v1.4 step 2b: robustness of the e13 screen leaders (LightGBM only; still screening, not the full v1.3 config).

Written after e13. Candidates = every e13 variant with delta <= -0.0030 (fixed list, 5 variants):
  SEM            + SKU semantics
  ALL-RR         + EB + PET + SEM
  H1 y_q 0.05    masked pairs (steady-state rate) weight 0.05
  H1 y_23 0.05   masked pairs (months 2-3) weight 0.05
  H1 y_23 0.1    masked pairs (months 2-3) weight 0.1
1. Seeds 43/44/45 (none used in e13 for the candidates), each candidate paired with the reference of the SAME seed;
   pooled CI: per-pair delta averaged over seeds, then outlet bootstrap.
2. Other labels: masked pairs of masks 0-4 (outlets outside val_pairs), models trained on val + backtest built on the
   masked history (as e12 A), 3 seeds. For H1 the extra rows come from masks 5-9 at outlets NOT in the evaluated mask.
Multiple comparisons: e13 compared 16 variants; a candidate counts as robust only if (1) the pooled CI excludes 0 and
(2) the masked-pair delta is <= 0 for both targets.
Run: cd ml/experiments; EXP_CACHE=cache_v14.pkl python e14.py
"""
import os
os.environ.setdefault("EXP_CACHE", "cache_v14.pkl")
from harness import *
from joblib import Parallel, delayed
from v14_features import EB, PET, SEM

T0 = time.time()
MKALL = pickle.load(open("masks.pkl", "rb")); MK = MKALL["rows"].assign(is_bt=0, is_mask=1)
v["is_mask"] = 0; bt["is_mask"] = 0
outl = v["outlet_id"].to_numpy(); val_out = set(outl)
B = F.FEATURES; FM = B + ["is_mask"]
CANDS = {"SEM": (B + SEM, None, 0), "ALL-RR": (B + EB + PET + SEM, None, 0),
         "H1 y_q 0.05": (FM, "y_q", 0.05), "H1 y_23 0.05": (FM, "y_23", 0.05), "H1 y_23 0.1": (FM, "y_23", 0.1)}

def boot(d, groups, n=1000, seed=42):
    rng = np.random.default_rng(seed); ug = np.unique(groups); ix = {g: np.where(groups == g)[0] for g in ug}
    s = np.array([d[np.concatenate([ix[g] for g in rng.choice(ug, len(ug))])].mean() for _ in range(n)])
    return np.percentile(s, 2.5), np.percentile(s, 97.5)

def oof(feats, seed, tgt=None, w=0.0):
    Xv, Xb = prep(v, feats), prep(bt, feats); p = np.zeros(len(v))
    if tgt:
        M_ = MK[MK[tgt].notna()]; Xm, Ym = prep(M_, feats), np.log1p(M_[tgt].to_numpy())
    for tr, te in folds:
        X = [Xv.iloc[tr], Xb]; Y = [ly[tr], yb]; W = [np.ones(len(tr)), np.full(len(Xb), F.BT_WEIGHT)]
        if tgt: X.append(Xm); Y.append(Ym); W.append(np.full(len(Ym), w))
        p[te] = lgb.LGBMRegressor(**F.PARAMS, random_state=seed).fit(pd.concat(X), np.concatenate(Y), sample_weight=np.concatenate(W)).predict(Xv.iloc[te])
    return p

# ---------------------------------------------------------------- 1. other seeds, paired
SEEDS = (43, 44, 45)
PART = os.environ.get("E14_PART", "all")   # "2" = masked-pair part only (part 1 already in e14.log)

def part1():
  jobs = [("REF", (B, None, 0), s) for s in SEEDS] + [(k, c, s) for k, c in CANDS.items() for s in SEEDS]
  out = Parallel(n_jobs=8, backend="loky")(delayed(oof)(c[0], s, c[1], c[2]) for _, c, s in jobs)
  P = {(k, s): p for (k, _, s), p in zip(jobs, out)}
  print(f"1. seeds {SEEDS}, paired with the reference of the same seed  [{time.time()-T0:.0f}s]")
  for k in CANDS:
      ds = [np.abs(P[(k, s)] - ly) - np.abs(P[("REF", s)] - ly) for s in SEEDS]
      d = np.mean(ds, axis=0); lo, hi = boot(d, outl)
      fw = sum(d[te].mean() < 0 for _, te in folds)
      print(f"  {k:14s} per seed {' '.join(f'{x.mean():+.4f}' for x in ds)} | pooled {d.mean():+.4f} CI95 [{lo:+.4f},{hi:+.4f}] folds {fw}/5")

if PART == "all":
    part1()

# ---------------------------------------------------------------- 2. masked pairs (other labels)
# v14 features on each masked backtest (history at the row's cutoff WITHOUT the mask's pairs); cached
from ml.features.history import build_history
from v14_features import all_v14
CACHE_BT = "masks_bt_v14.pkl"
def bt_v14(k):
    key = set(zip(MK.loc[MK["mask"] == k, "outlet_id"], MK.loc[MK["mask"] == k, "sku_id"]))
    cl = C["clean"]; ck = cl[~pd.Series(list(zip(cl["outlet_id"], cl["sku_id"]))).isin(key).to_numpy()]
    b = MKALL["eval"][k]["bt"]; parts = []
    for cut in sorted(b["cut"].unique()):
        f = all_v14(build_history(ck, raw.outlets, raw.skus, cutoff_month=cut)); f["cut"] = cut; parts.append(f)
    f = pd.concat(parts); cols = [c for c in f.columns if c not in ("outlet_id", "sku_id", "cut")]
    return k, b.drop(columns=[c for c in cols if c in b]).merge(f, on=["cut", "outlet_id", "sku_id"], how="left")
if os.path.exists(CACHE_BT):
    BTV = pickle.load(open(CACHE_BT, "rb"))
else:
    BTV = dict(Parallel(n_jobs=5, backend="loky")(delayed(bt_v14)(k) for k in range(5)))
    pickle.dump(BTV, open(CACHE_BT, "wb"))
print(f"masked backtests with v14 features ready  [{time.time()-T0:.0f}s]", flush=True)
def run_mask(k, name, feats, tgt, w, seeds=3):
    g, b = MKALL["eval"][k]["grid"], BTV[k]
    lv = {c: sorted(set(g[c].astype(str)) | set(b[c].astype(str))) for c in F.MODEL_CATS}
    def X_(df):
        X = df.copy()
        for c in F.MODEL_CATS: X[c] = pd.Categorical(X[c].astype(str), categories=lv[c])
        if "is_bt" not in X: X["is_bt"] = 0
        if "is_mask" not in X: X["is_mask"] = 0
        return X[feats]
    vk = raw.val.merge(g, on=["outlet_id", "sku_id"], how="left"); vk["is_bt"] = 0
    E = MK[(MK["mask"] == k) & ~MK["outlet_id"].isin(val_out)]
    X = [X_(vk), X_(b)]; Y = [np.log1p(vk["units_per_month"].to_numpy()), np.log1p(b["y"].to_numpy())]
    W = [np.ones(len(vk)), np.full(len(b), F.BT_WEIGHT)]
    if tgt:
        ex = MK[(MK["mask"] >= 5) & MK[tgt].notna() & ~MK["outlet_id"].isin(set(E["outlet_id"]))]
        X.append(X_(ex)); Y.append(np.log1p(ex[tgt].to_numpy())); W.append(np.full(len(ex), w))
    X, Y, W = pd.concat(X), np.concatenate(Y), np.concatenate(W)
    p = np.mean([lgb.LGBMRegressor(**F.PARAMS, random_state=config.SEED + s).fit(X, Y, sample_weight=W).predict(X_(E)) for s in range(seeds)], axis=0)
    return name, k, E[["outlet_id", "sku_id", "y_q", "y_23"]].assign(p=p)

jobs = [(k, "REF", B, None, 0) for k in range(5)] + [(k, n, c[0], c[1], c[2]) for n, c in CANDS.items() for k in range(5)]
res = Parallel(n_jobs=8, backend="loky")(delayed(run_mask)(*j) for j in jobs)
R = {}
for n, k, df in res: R.setdefault(n, []).append(df)
R = {n: pd.concat(sorted(dfs, key=lambda d: d.index.min())).sort_values(["outlet_id", "sku_id"]).reset_index(drop=True) for n, dfs in R.items()}
ref = R["REF"]
print(f"\n2. masked pairs (masks 0-4, outlets outside val; 3 seeds)  [{time.time()-T0:.0f}s]")
for tgt in ("y_q", "y_23"):
    m = ref[tgt].notna().to_numpy(); yy = np.log1p(ref.loc[m, tgt].to_numpy()); er = np.abs(ref.loc[m, "p"].to_numpy() - yy)
    print(f"  target {tgt} n={m.sum()}: REF LogMAE {er.mean():.4f}")
    for n in CANDS:
        d = np.abs(R[n].loc[m, "p"].to_numpy() - yy) - er; lo, hi = boot(d, ref.loc[m, "outlet_id"].to_numpy())
        print(f"    {n:14s} delta {d.mean():+.4f} CI95 [{lo:+.4f},{hi:+.4f}]")
print("total", round(time.time() - T0))
