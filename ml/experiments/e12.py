"""v1.4 step 1: evaluation of v1.1 vs v1.3 on labels OTHER than val_pairs (run after prep_v14.py).

A. Masked-pair backtest (masks 0-4 of masks.pkl). For mask k the whole history, all grid features and the backtest are
   rebuilt without the masked pairs. Models are trained exactly like production (2000 val rows weight 1 + backtest rows
   weight 0.1; LightGBM 5 seeds, CatBoost 1 seed, peer-feature LightGBM 5 seeds) and predict the masked pairs.
   Only masked pairs at outlets OUTSIDE val_pairs are scored, so no val label of the same outlet is used for training.
   Targets: y_q (steady-state rate, all masked pairs) and y_23 (months 2-3 after first shipment, intro-type pairs only).
   Masked pairs were chosen by reps (selection bias) - absolute levels are not comparable with val; model ranking is.
B. Temporal check on historical introductions (backtest rows, features at their own cutoff): GroupKFold(5) by outlet;
   train = train-outlet rows with cutoff <= 2026-05, test = test-outlet rows with cutoff 2026-07..2026-08.
   No val rows (their target lies in the future).
Run: cd ml/experiments; EXP_CACHE=cache_v14.pkl python e12.py
"""
import os
os.environ.setdefault("EXP_CACHE", "cache_v14.pkl")
from harness import *
from catboost import CatBoostRegressor
from joblib import Parallel, delayed
from ml.features.neighbor_features import NEIGHBOR_FEATURES

FN = F.FEATURES + NEIGHBOR_FEATURES
MK = pickle.load(open("masks.pkl", "rb"))
val_out = set(raw.val["outlet_id"])
LSEEDS = 5

def X_(df, feats, levels_):
    X = df.copy()
    for c in F.MODEL_CATS:
        X[c] = pd.Categorical(X[c].astype(str), categories=levels_[c])
    if "is_bt" not in X: X["is_bt"] = 0
    return X[feats]

def cat_xy(X):
    X = X.copy()
    for c in F.MODEL_CATS: X[c] = X[c].astype(str)
    return X

def fit_lgb(X, Y, W, seeds, seed0=config.SEED):
    return [lgb.LGBMRegressor(**F.PARAMS, random_state=seed0 + s).fit(X, Y, sample_weight=W) for s in range(seeds)]

def fit_cat(X, Y, W, seed0=config.SEED):
    return CatBoostRegressor(**F.CAT_PARAMS, random_seed=seed0).fit(cat_xy(X), Y, sample_weight=W, cat_features=F.MODEL_CATS)

def boot_delta(d, groups, n=1000, seed=42):
    rng = np.random.default_rng(seed); ug = np.unique(groups); ix = {g: np.where(groups == g)[0] for g in ug}; bs = []
    for _ in range(n):
        ii = np.concatenate([ix[g] for g in rng.choice(ug, len(ug))]); bs.append(d[ii].mean())
    return np.percentile(bs, 2.5), np.percentile(bs, 97.5)

t0 = time.time()
# ============================================================================ A. masked pairs
def run_mask(k):
    g, b = MK["eval"][k]["grid"], MK["eval"][k]["bt"]
    lv = {c: sorted(set(g[c].astype(str)) | set(b[c].astype(str))) for c in F.MODEL_CATS}
    vk = raw.val.merge(g, on=["outlet_id", "sku_id"], how="left"); vk["is_bt"] = 0
    yk = np.log1p(vk["units_per_month"].to_numpy())
    M = MK["rows"][(MK["rows"]["mask"] == k) & ~MK["rows"]["outlet_id"].isin(val_out)].copy(); M["is_bt"] = 0
    Xa = pd.concat([X_(vk, F.FEATURES, lv), X_(b, F.FEATURES, lv)]); Xn = pd.concat([X_(vk, FN, lv), X_(b, FN, lv)])
    Y = np.r_[yk, np.log1p(b["y"].to_numpy())]; W = np.r_[np.ones(len(vk)), np.full(len(b), F.BT_WEIGHT)]
    p_l = np.mean([m.predict(X_(M, F.FEATURES, lv)) for m in fit_lgb(Xa, Y, W, LSEEDS)], axis=0)
    p_c = fit_cat(Xa, Y, W).predict(cat_xy(X_(M, F.FEATURES, lv)))
    p_n = np.mean([m.predict(X_(M, FN, lv)) for m in fit_lgb(Xn, Y, W, LSEEDS)], axis=0)
    # starter rule on the masked (cleaned) history: median steady-state rate of stocked pairs by SKU x (KA | type)
    st = g[g["n_ship"].fillna(0) >= 2][["sku_id", "type", "is_key_account", "q_hist"]].copy()
    st["cat"] = np.where(st["is_key_account"] == 1, "KA", st["type"].astype(str))
    rate = st.groupby(["sku_id", "cat"], observed=True)["q_hist"].median(); skm = st.groupby("sku_id", observed=True)["q_hist"].median()
    mc = np.where(M["is_key_account"] == 1, "KA", M["type"].astype(str))
    p_b = np.array([rate.get((s, c), skm.get(s, 0.0)) for s, c in zip(M["sku_id"], mc)])
    M["p_lgb"], M["p_cat"], M["p_nb"], M["p_base"] = p_l, p_c, p_n, np.log1p(p_b)
    return M

Ms = Parallel(n_jobs=5, backend="loky")(delayed(run_mask)(k) for k in range(5))
M = pd.concat(Ms, ignore_index=True)
new_m = M["is_new"].to_numpy() == 1
M["p_v13"] = np.where(new_m, M["p_nb"], 0.5 * M["p_lgb"] + 0.5 * M["p_cat"])
print(f"A. masked pairs scored: {len(M)} (outlets {M.outlet_id.nunique()}, new-outlet pairs {new_m.sum()}, intro-type {M.y_23.notna().sum()})  [{time.time()-t0:.0f}s]")
for tgt in ("y_q", "y_23"):
    m = M[tgt].notna().to_numpy(); yy = np.log1p(M.loc[m, tgt].to_numpy())
    row = {k: np.mean(np.abs(M.loc[m, f"p_{k}"].to_numpy() - yy)) for k in ("base", "lgb", "cat", "v13")}
    bias = {k: np.mean(yy - M.loc[m, f"p_{k}"].to_numpy()) for k in ("lgb", "v13")}
    d = np.abs(M.loc[m, "p_v13"].to_numpy() - yy) - np.abs(M.loc[m, "p_lgb"].to_numpy() - yy)
    lo, hi = boot_delta(d, M.loc[m, "outlet_id"].to_numpy())
    print(f"  target {tgt} (n={m.sum()}): LogMAE starter-rule {row['base']:.4f} | v1.1 {row['lgb']:.4f} | CatBoost {row['cat']:.4f} | "
          f"v1.3 {row['v13']:.4f}  delta v1.3-v1.1 {d.mean():+.4f} CI95 [{lo:+.4f},{hi:+.4f}]  bias(y-pred) v1.1 {bias['lgb']:+.3f} v1.3 {bias['v13']:+.3f}")
    for gname, gm in M[m].groupby("group"):
        yy_ = np.log1p(gm[tgt].to_numpy())
        print(f"      {gname[:22]:22s} n={len(gm):4d} v1.1 {np.mean(np.abs(gm.p_lgb - yy_)):.3f} v1.3 {np.mean(np.abs(gm.p_v13 - yy_)):.3f}")
mn = new_m & M["y_q"].notna().to_numpy()
if mn.sum():
    yy = np.log1p(M.loc[mn, "y_q"].to_numpy())
    print(f"  new outlets (y_q, n={mn.sum()}): v1.1 {np.mean(np.abs(M.loc[mn,'p_lgb']-yy)):.4f} ens {np.mean(np.abs(0.5*M.loc[mn,'p_lgb']+0.5*M.loc[mn,'p_cat']-yy)):.4f} v1.3 (peer model) {np.mean(np.abs(M.loc[mn,'p_nb']-yy)):.4f}")
pickle.dump(M, open("e12_masked.pkl", "wb"))

# ============================================================================ B. temporal check on historical introductions
B = bt.reset_index(drop=True)
lvB = {c: sorted(set(B[c].astype(str))) for c in F.MODEL_CATS}
XB = X_(B, F.FEATURES, lvB); yB = np.log1p(B["y"].to_numpy()); ob = B["outlet_id"].astype(str).to_numpy()
tr_cut, te_cut = B["cut"] <= "2026-05", B["cut"].isin(["2026-07", "2026-08"])
pl, pc = np.full(len(B), np.nan), np.full(len(B), np.nan)
def run_fold(tr_o, te_o):
    tr = np.where(np.isin(ob, tr_o) & tr_cut)[0]; te = np.where(np.isin(ob, te_o) & te_cut)[0]
    W = np.ones(len(tr))
    a = np.mean([m.predict(XB.iloc[te]) for m in fit_lgb(XB.iloc[tr], yB[tr], W, 3)], axis=0)
    c = fit_cat(XB.iloc[tr], yB[tr], W).predict(cat_xy(XB.iloc[te]))
    return te, a, c
uo_b = np.unique(ob)
gk = list(GroupKFold(5).split(uo_b, groups=uo_b))
res_ = Parallel(n_jobs=5, backend="loky")(delayed(run_fold)(uo_b[a], uo_b[b]) for a, b in gk)
for te, a, c in res_:
    pl[te], pc[te] = a, c
m = ~np.isnan(pl)
e_l, e_e = np.abs(pl[m] - yB[m]), np.abs(0.5 * pl[m] + 0.5 * pc[m] - yB[m])
lo, hi = boot_delta(e_e - e_l, ob[m])
print(f"\nB. temporal check: test rows {m.sum()} (cutoffs 2026-07/08, {len(np.unique(ob[m]))} outlets; train rows cutoff <= 2026-05)")
print(f"  LogMAE LightGBM {e_l.mean():.4f} | CatBoost {np.mean(np.abs(pc[m]-yB[m])):.4f} | ensemble {e_e.mean():.4f}  "
      f"delta ens-LGBM {np.mean(e_e-e_l):+.4f} CI95 [{lo:+.4f},{hi:+.4f}];  new-outlet rows in test: {int((B.loc[m,'is_new']==1).sum())}")
print("total", round(time.time() - t0))
