"""v1.2 robustness: is the gain of the peer features stable across other outlet splits and seeds?

Three extra GroupKFold splits (outlets shuffled with seeds 1..3), seeds offset by 100, so neither the
fold assignment nor the tree randomness of e8 is reused. Run after prep_nb.py.
"""
import os, sys
os.environ.setdefault("EXP_CACHE", "cache_nb.pkl")
import harness as H
from harness import *
from ml.features.neighbor_features import NEIGHBOR_FEATURES
feats_new = F.FEATURES + NEIGHBOR_FEATURES
uo = np.unique(v["outlet_id"].astype(str))
for split in (1, 2, 3):
    perm = {o: i for i, o in enumerate(np.random.default_rng(split).permutation(uo))}
    gid = v["outlet_id"].astype(str).map(perm).to_numpy()
    fo = list(GroupKFold(n_splits=5).split(v, ly, groups=gid % 5 * 100000 + gid))
    H.folds[:] = fo
    old_seed = config.SEED; config.SEED = 100 * split
    a = H.lgb_oof(seeds=3); b = H.lgb_oof(seeds=3, feats=feats_new)
    c = H.lgb_oof({"objective": "regression"}, seeds=3, feats=feats_new)
    config.SEED = old_seed
    ea, eb, ec = np.abs(a - ly), np.abs(b - ly), np.abs(c - ly)
    fd = [round(float((eb - ea)[te].mean()), 4) for _, te in fo]
    fc = [round(float((ec - ea)[te].mean()), 4) for _, te in fo]
    print(f"split {split}: ref={ea.mean():.4f} | +peer huber={eb.mean():.4f} delta={eb.mean()-ea.mean():+.4f} folds {fd}"
          f" | +peer L2={ec.mean():.4f} delta={ec.mean()-ea.mean():+.4f} folds {fc}", flush=True)
