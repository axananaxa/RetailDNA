"""v1.4 step 1, B breakdown (written after seeing B's aggregate result; diagnostic, not a confirmatory test).
Same temporal design as e12.py B, predictions saved; error split by outlet history length at the cutoff."""
import os
os.environ.setdefault("EXP_CACHE", "cache_v14.pkl")
from harness import *
from catboost import CatBoostRegressor
from joblib import Parallel, delayed
B = bt.reset_index(drop=True)
lvB = {c: sorted(set(B[c].astype(str))) for c in F.MODEL_CATS}
XB = B[F.FEATURES].copy()
for c in F.MODEL_CATS: XB[c] = pd.Categorical(B[c].astype(str), categories=lvB[c])
XC = XB.copy()
for c in F.MODEL_CATS: XC[c] = XC[c].astype(str)
yB = np.log1p(B["y"].to_numpy()); ob = B["outlet_id"].astype(str).to_numpy()
tr_cut, te_cut = (B["cut"] <= "2026-05").to_numpy(), B["cut"].isin(["2026-07", "2026-08"]).to_numpy()
def run_fold(tr_o, te_o):
    tr = np.where(np.isin(ob, tr_o) & tr_cut)[0]; te = np.where(np.isin(ob, te_o) & te_cut)[0]
    a = np.mean([lgb.LGBMRegressor(**F.PARAMS, random_state=config.SEED + s).fit(XB.iloc[tr], yB[tr]).predict(XB.iloc[te]) for s in range(3)], axis=0)
    c = CatBoostRegressor(**F.CAT_PARAMS, random_seed=config.SEED).fit(XC.iloc[tr], yB[tr], cat_features=F.MODEL_CATS).predict(XC.iloc[te])
    return te, a, c
uo = np.unique(ob)
res = Parallel(n_jobs=5, backend="loky")(delayed(run_fold)(uo[a], uo[b]) for a, b in GroupKFold(5).split(uo, groups=uo))
pl, pc = np.full(len(B), np.nan), np.full(len(B), np.nan)
for te, a, c in res: pl[te], pc[te] = a, c
m = ~np.isnan(pl); D = B[m].copy(); D["pl"], D["pc"], D["ly"] = pl[m], pc[m], yB[m]
D["pe"] = 0.5 * D.pl + 0.5 * D.pc
D["hist"] = pd.cut(D["months_active"].fillna(0), [-1, 0, 2, 5, 99], labels=["0 (opening)", "1-2", "3-5", "6+"])
print(f"train rows (cut<=2026-05): {tr_cut.sum()}, share months_active==0: {(B.loc[tr_cut,'months_active'].fillna(0)==0).mean():.3f}; test rows {m.sum()}")
print(f"y: train median {B.loc[tr_cut,'y'].median():.2f}, zero share {(B.loc[tr_cut,'y']==0).mean():.3f}; test median {D.y.median():.2f}, zero share {(D.y==0).mean():.3f}")
for k, g in D.groupby("hist", observed=True):
    el, ec, ee = (np.abs(g[c] - g.ly).mean() for c in ("pl", "pc", "pe"))
    print(f"  outlet history {k:12s} n={len(g):5d} LGBM {el:.4f} Cat {ec:.4f} ens {ee:.4f}  ens-LGBM {ee-el:+.4f}  bias LGBM {np.mean(g.ly-g.pl):+.3f} Cat {np.mean(g.ly-g.pc):+.3f}")
g = D[D["months_active"].fillna(0) >= 3]
print(f"  rows at outlets with >=3 months history (closest to val): ens-LGBM {np.mean(np.abs(g.pe-g.ly)-np.abs(g.pl-g.ly)):+.4f}")
