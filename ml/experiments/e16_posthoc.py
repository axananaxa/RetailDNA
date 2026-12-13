"""E16 (v1.5): post-hoc bias correction of the production v1.3 ensemble in log space.

Pre-registered (written before running):
  Hypotheses
    H1  global shift  c = median(ln(1+y) - ln(1+p)) added to ln(1+p)
    H2  shift per product group (5 values)
    H3  shift per (new outlet? × product group)
  Honest estimation: every correction is cross-fitted — estimated on OOF rows of the OTHER outlets
  (GroupKFold by outlet, the production folds), applied to the held-out outlets. Repeated on 20 random
  outlet splits to check stability. Hidden targets are never used.
  Acceptance (all required):
    a) pooled ΔLogMAE < 0 with paired outlet-bootstrap 95% CI upper bound < 0
    b) Δ < 0 on ≥ 4 of 5 production folds
    c) Δ < 0 on ≥ 90% of the 20 random outlet splits
    d) S3 is not touched (ranking uses EV from the same predictions — reported separately if a shift is accepted)
Output: artifacts/experiments/e16_oof.parquet (OOF of the production run) and a printed table.
"""
import sys, time
from pathlib import Path
import numpy as np, pandas as pd
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from sklearn.model_selection import GroupKFold
from ml import config
from ml.pipeline import load_raw, clean_shipments, build_history, build_grid_features, OfficialBaseline, build_backtest, Forecaster

OUT = config.ARTIFACTS / "experiments"; OUT.mkdir(parents=True, exist_ok=True)
CACHE = OUT / "e16_oof.parquet"


def production_oof() -> pd.DataFrame:
    if CACHE.exists():
        return pd.read_parquet(CACHE)
    t0 = time.time()
    raw = load_raw(None)
    clean, _ = clean_shipments(raw.ship, raw.skus)
    h = build_history(clean, raw.outlets, raw.skus)
    grid = build_grid_features(h); grid.attrs.pop("item_sim", None)
    bl = OfficialBaseline(raw.ship, raw.outlets, raw.skus)
    base_val = bl.predict(raw.val)
    grid["baseline_pred"] = bl.predict(grid[["outlet_id", "sku_id"]].astype(str))
    bt = build_backtest(clean, raw.outlets, raw.skus)
    res = Forecaster(seeds=5, contributions=False).fit_predict(raw.val, grid, bt, base_val)
    oof = res.oof.copy(); oof["selected"] = res.selected
    oof.to_parquet(CACHE)
    print(f"production OOF recomputed in {time.time() - t0:.0f}s, selected={res.selected}", flush=True)
    return oof


def corrected(lp, ly, keys, tr, te):
    """Median residual per key estimated on tr, applied to te (unknown key -> global median of tr)."""
    r = ly[tr] - lp[tr]
    glob = np.median(r)
    m = pd.Series(r).groupby(keys[tr]).median().to_dict()
    return lp[te] + np.array([m.get(k, glob) for k in keys[te]])


def main():
    oof = production_oof()
    sel = f"pred_{oof['selected'].iloc[0]}"
    ly = np.log1p(oof["y"].to_numpy()); lp = np.log1p(oof[sel].clip(lower=0).to_numpy())
    outl = oof["outlet_id"].to_numpy()
    variants = {
        "H1 global": np.zeros(len(oof), dtype=object),
        "H2 group": oof["group"].astype(str).to_numpy(),
        "H3 new×group": (oof["is_new"].astype(int).astype(str) + "|" + oof["group"].astype(str)).to_numpy(),
    }
    base_err = np.abs(lp - ly)
    print(f"production {sel}: LogMAE={base_err.mean():.4f}  median residual={np.median(ly - lp):+.4f}  n={len(oof)}")
    prod_folds = [(np.where(oof['fold'] != i)[0], np.where(oof['fold'] == i)[0]) for i in sorted(oof['fold'].unique())]
    rng = np.random.default_rng(config.SEED)
    for name, keys in variants.items():
        # production folds
        lp2 = lp.copy()
        fold_d = []
        for tr, te in prod_folds:
            lp2[te] = corrected(lp, ly, keys, tr, te)
            fold_d.append(np.abs(lp2[te] - ly[te]).mean() - base_err[te].mean())
        err2 = np.abs(lp2 - ly)
        d = err2.mean() - base_err.mean()
        # paired bootstrap over outlets
        uo, inv = np.unique(outl, return_inverse=True)
        diff_o = np.bincount(inv, err2 - base_err); cnt_o = np.bincount(inv)
        bs = []
        for _ in range(2000):
            s = rng.integers(0, len(uo), len(uo))
            bs.append(diff_o[s].sum() / cnt_o[s].sum())
        lo, hi = np.quantile(bs, [0.025, 0.975])
        # 20 random outlet splits
        wins = 0
        for r in range(20):
            gk = GroupKFold(n_splits=5)
            perm = rng.permutation(len(uo)); g = perm[inv]
            lp3 = lp.copy()
            for tr, te in gk.split(lp, ly, groups=g):
                lp3[te] = corrected(lp, ly, keys, tr, te)
            wins += np.abs(lp3 - ly).mean() < base_err.mean()
        acc = hi < 0 and sum(x < 0 for x in fold_d) >= 4 and wins >= 18
        print(f"{name:14s} Δ={d:+.4f} CI[{lo:+.4f}; {hi:+.4f}] folds<0: {sum(x < 0 for x in fold_d)}/5 "
              f"({', '.join(f'{x:+.4f}' for x in fold_d)}) random splits<0: {wins}/20 -> {'ACCEPT' if acc else 'reject'}")


if __name__ == "__main__":
    main()
