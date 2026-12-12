"""v1.3: CatBoost, CatBoost + LightGBM ensemble, and a pre-registered strategy for new outlets.

PRE-REGISTERED before the first run (12.12.2026); parameters are fixed, nothing is tuned on val.

H1  CatBoost (RMSE, depth 6, lr 0.05, 1000 trees, l2 3; same features, same backtest rows with weight 0.1,
    type/locality/group as native categoricals) is better than production LightGBM.
H2  Ensemble 0.5 * LightGBM (production) + 0.5 * CatBoost in log space is better than production.
H3  New outlets (is_new = 1): route their pairs to LightGBM with the v1.2 peer features
    (ml/experiments/neighbor_features.py); all other pairs keep the production forecast.
    The v1.2 main split produced this hypothesis (-0.026 on new outlets), so H3 is judged ONLY on
    independent splits, never on the main split.

Adoption criterion (all must hold):
  a) main split (H1, H2): paired outlet-bootstrap 95% CI of delta LogMAE entirely below 0;
  b) independent splits (3 reshuffled GroupKFold splits, other seeds): delta < 0 on every split;
     for H3 the pooled delta on new-outlet pairs < 0 on every split and its bootstrap CI below 0 on the pooled splits;
  c) S3 utility (production strategy) not worse than -2 %, S2 proxy not worse (e9.py);
  d) pipeline runtime stays well under 30 min and the result is deterministic.

CONFIRMATION of the final v1.3 model (added after H1-H3, before running it; no new hypothesis):
  combo = new outlets -> LightGBM + peer features, other pairs -> 0.5 LightGBM + 0.5 CatBoost.
  Pass if delta < 0 on each of the 3 independent splits AND the 95% outlet-bootstrap CI of the delta
  pooled over the 3 splits (all 2000 pairs) is entirely below 0.

Run: EXP_CACHE=cache_nb.pkl python ml/experiments/e11.py   (after prep.py and prep_nb.py)

DEVIATION (recorded after the main split, before any independent-split result was seen): CatBoost costs ~43 s
per fit, so the independent splits were run with 1 CatBoost seed instead of 3 to stay in the 60-min budget:
E11_PART=independent IND_CAT_SEEDS=1 python e11.py
"""
import os
os.environ.setdefault("EXP_CACHE", "cache_nb.pkl")
import harness as H
from harness import *
from catboost import CatBoostRegressor
from ml.features.neighbor_features import NEIGHBOR_FEATURES

CAT_SEEDS = int(os.environ.get("CAT_SEEDS", 3))
CAT_PARAMS = dict(loss_function="RMSE", depth=6, learning_rate=0.05, iterations=1000, l2_leaf_reg=3.0,
                  verbose=0, thread_count=4, allow_writing_files=False)
CATS = F.MODEL_CATS
is_new = v["is_new"].to_numpy() == 1
og = v["outlet_id"].astype(str).to_numpy(); uo = np.unique(og)
idx = {o: np.where(og == o)[0] for o in uo}


def cat_oof(fo, seeds=CAT_SEEDS, seed0=None):
    seed0 = config.SEED if seed0 is None else seed0
    feats = F.FEATURES
    Xv, Xb = prep(v, feats), prep(bt, feats)
    for X in (Xv, Xb):
        for c in CATS:
            X[c] = X[c].astype(str)
    p = np.zeros(len(v)); t = time.time()
    for tr, te in fo:
        X = pd.concat([Xv.iloc[tr], Xb]); Y = np.r_[ly[tr], yb]
        W = np.r_[np.ones(len(tr)), np.full(len(Xb), F.BT_WEIGHT)]
        ps = [CatBoostRegressor(**CAT_PARAMS, random_seed=seed0 + s).fit(X, Y, sample_weight=W, cat_features=CATS)
              .predict(Xv.iloc[te]) for s in range(seeds)]
        p[te] = np.mean(ps, axis=0)
    return p, time.time() - t


def boot(d, rows=None, n=1000, seed=42):
    rng = np.random.default_rng(seed); bs = []
    pool = uo if rows is None else np.unique(og[rows])
    sub = {o: idx[o] if rows is None else idx[o][rows[idx[o]]] for o in pool}
    for _ in range(n):
        ii = np.concatenate([sub[o] for o in rng.choice(pool, len(pool))]); bs.append(d[ii].mean())
    return np.percentile(bs, 2.5), np.percentile(bs, 97.5)


def paired(a, b, name, fo):
    d = np.abs(b - ly) - np.abs(a - ly)
    fd = [round(float(d[te].mean()), 4) for _, te in fo]
    lo, hi = boot(d)
    print(f"  {name}: delta={d.mean():+.4f} CI95 [{lo:+.4f},{hi:+.4f}] folds {fd} better {sum(x < 0 for x in fd)}/5 "
          f"| new outlets {d[is_new].mean():+.4f} established {d[~is_new].mean():+.4f}", flush=True)


R = {}
t = time.time()
MAIN = os.environ.get("E11_PART", "all") != "independent"   # main-split part is saved to e11.pkl
if MAIN:
    R["lgb"] = lgb_oof(seeds=5); tl = time.time() - t
    rep("production LightGBM (5 seeds)", R["lgb"], f"{tl:.0f}s")
    R["cat"], tc = cat_oof(folds); rep(f"CatBoost ({CAT_SEEDS} seeds)", R["cat"], f"{tc:.0f}s")
    R["ens"] = 0.5 * R["lgb"] + 0.5 * R["cat"]; rep("ensemble 0.5 LGBM + 0.5 Cat", R["ens"])
    R["lgb_nb"] = lgb_oof(seeds=5, feats=F.FEATURES + NEIGHBOR_FEATURES)
    R["route_new"] = np.where(is_new, R["lgb_nb"], R["lgb"]); rep("H3 route new outlets (main split, NOT confirmatory)", R["route_new"])
    print("main split, paired vs production:")
    for k in ("cat", "ens", "route_new"):
        paired(R["lgb"], R[k], k, folds)
    pickle.dump(R, open("e11.pkl", "wb"))

IND_CAT_SEEDS = int(os.environ.get("IND_CAT_SEEDS", CAT_SEEDS))
print(f"independent splits (reshuffled outlets, seeds 100*split; LightGBM 3 seeds, CatBoost {IND_CAT_SEEDS}):")
D_new, D_combo, SPLITS = [], [], {}
for split in (1, 2, 3):
    perm = {o: i for i, o in enumerate(np.random.default_rng(split).permutation(uo))}
    gid = v["outlet_id"].astype(str).map(perm).to_numpy()
    fo = list(GroupKFold(n_splits=5).split(v, ly, groups=gid % 5 * 100000 + gid))
    H.folds[:] = fo
    s0 = config.SEED; config.SEED = 100 * split
    a = H.lgb_oof(seeds=3)
    nb = H.lgb_oof(seeds=3, feats=F.FEATURES + NEIGHBOR_FEATURES)
    config.SEED = s0
    c, _ = cat_oof(fo, seeds=IND_CAT_SEEDS, seed0=100 * split)
    e = 0.5 * a + 0.5 * c
    r = np.where(is_new, nb, a)
    combo = np.where(is_new, nb, e)
    SPLITS[split] = dict(lgb=a, lgb_nb=nb, cat=c, folds=fo)
    ea = np.abs(a - ly)
    out = {k: (np.abs(x - ly) - ea) for k, x in (("cat", c), ("ens", e), ("route_new", r), ("combo", combo))}
    D_new.append(out["route_new"]); D_combo.append(out["combo"])
    print(f"  split {split}: production={ea.mean():.4f} | " + " | ".join(
        f"{k} delta={d.mean():+.4f} (folds better {sum(d[te].mean() < 0 for _, te in fo)}/5)" for k, d in out.items())
        + f" | H3 on new outlets {out['route_new'][is_new].mean():+.4f}", flush=True)
dn = np.mean(D_new, axis=0)
lo, hi = boot(dn, rows=is_new)
print(f"H3 pooled over independent splits, new-outlet pairs (n={is_new.sum()}): delta={dn[is_new].mean():+.4f} CI95 [{lo:+.4f},{hi:+.4f}]")
dc = np.mean(D_combo, axis=0)
lo, hi = boot(dc)
print(f"COMBO (final v1.3) pooled over independent splits, all pairs (n={len(dc)}): delta={dc.mean():+.4f} CI95 [{lo:+.4f},{hi:+.4f}] "
      f"| per split {[round(float(d.mean()), 4) for d in D_combo]} | new {dc[is_new].mean():+.4f} established {dc[~is_new].mean():+.4f}")
pickle.dump(SPLITS, open("e11_independent.pkl", "wb"))
print("total", round(time.time() - t))
