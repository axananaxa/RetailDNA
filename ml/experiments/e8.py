"""v1.2: peer-demand features (district x type, type x area) + Huber/L2 ensemble re-check.

Run: EXP_CACHE=cache_nb.pkl python ml/experiments/e8.py   (after prep.py and prep_nb.py)
Same folds, same 5 seeds as production; paired outlet bootstrap for every comparison.
"""
import os
os.environ.setdefault("EXP_CACHE", "cache_nb.pkl")
from harness import *
from ml.features.neighbor_features import NEIGHBOR_FEATURES

og = v["outlet_id"].astype(str).to_numpy(); uo = np.unique(og)
idx = {o: np.where(og == o)[0] for o in uo}
no_group_hist = (v["n_group_stocked"].fillna(0).to_numpy() == 0) & (v["gshare_own"].fillna(0).to_numpy() == 0)
is_new = v["is_new"].to_numpy() == 1
pet = np.array([g.lower().startswith("корм") for g in grp])

def paired(a, b, name, mask=None):
    ea, eb = np.abs(a - ly), np.abs(b - ly); d = eb - ea
    fd = [round(float(d[te].mean()), 4) for _, te in folds]
    rng = np.random.default_rng(42); bs = []
    for _ in range(1000):
        ii = np.concatenate([idx[o] for o in rng.choice(uo, len(uo))]); bs.append(d[ii].mean())
    sub = ""
    for nm, m in (("pet", pet), ("noGrpHist", no_group_hist), ("new", is_new)):
        if m.sum(): sub += f" {nm}(n={m.sum()}):{d[m].mean():+.4f}"
    print(f"  {name}: delta={d.mean():+.4f} folds {fd} CI95 [{np.percentile(bs,2.5):+.4f},{np.percentile(bs,97.5):+.4f}] better_folds={sum(x<0 for x in fd)}/5{sub}", flush=True)
    return d.mean(), np.percentile(bs, 2.5), np.percentile(bs, 97.5)

print(f"subsets: pet={pet.sum()} no-group-history={no_group_hist.sum()} new-outlet={is_new.sum()} pet&noGrp={(pet&no_group_hist).sum()}")
t = time.time(); R = {}
G = ["nb_dt_gpen", "nb_dt_glq", "nb_ts_gpen", "nb_ts_glq", "nb_d_glq", "own_glq", "own_vs_dt_glq"]
S = ["nb_dt_spen", "nb_dt_slq", "nb_ts_slq"]
R["ref"] = lgb_oof(seeds=5); rep("ref huber (5s)", R["ref"], f"{time.time()-t:.0f}s")
R["nb_all"] = lgb_oof(seeds=5, feats=F.FEATURES + NEIGHBOR_FEATURES); rep("+ all peer features", R["nb_all"])
R["nb_g"] = lgb_oof(seeds=5, feats=F.FEATURES + G); rep("+ group-level peer features", R["nb_g"])
R["nb_s"] = lgb_oof(seeds=5, feats=F.FEATURES + S); rep("+ SKU-level peer features", R["nb_s"])
R["ref_l2"] = lgb_oof({"objective": "regression"}, seeds=5); rep("ref L2", R["ref_l2"])
R["nb_l2"] = lgb_oof({"objective": "regression"}, seeds=5, feats=F.FEATURES + NEIGHBOR_FEATURES); rep("+ peer L2", R["nb_l2"])
R["ens_ref"] = (R["ref"] + R["ref_l2"]) / 2; rep("ens huber+L2 (old feats)", R["ens_ref"])
R["ens_nb"] = (R["nb_all"] + R["nb_l2"]) / 2; rep("ens huber+L2 (+peer)", R["ens_nb"])
print("paired vs ref:")
for k in ("nb_all", "nb_g", "nb_s", "ref_l2", "nb_l2", "ens_ref", "ens_nb"):
    paired(R["ref"], R[k], k)
pickle.dump(R, open("e8.pkl", "wb")); print("total", round(time.time() - t))
