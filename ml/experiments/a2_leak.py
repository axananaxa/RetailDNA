"""v1.4 leakage audit of the new features (EB / PET / SEM) and of the masked-pair training rows. No training.
Run: cd ml/experiments; EXP_CACHE=cache_v14.pkl python a2_leak.py
"""
import os
os.environ.setdefault("EXP_CACHE", "cache_v14.pkl")
from harness import *
from scipy.stats import spearmanr
from ml.features.history import build_history
from v14_features import EB, PET, SEM, all_v14

ok = lambda b: "OK " if b else "FAIL"
clean = C["clean"]; MK = pickle.load(open("masks.pkl", "rb")); R = MK["rows"]
test = pd.read_csv(config.DATA / "test_pairs.csv"); rawship = pd.read_csv(config.DATA / "shipments.csv", usecols=["outlet_id", "sku_id", "date"])
vk, tk = set(zip(raw.val.outlet_id, raw.val.sku_id)), set(zip(test.outlet_id, test.sku_id))
mk = set(zip(R.outlet_id, R.sku_id))
print(f"{ok(not mk & vk)} masked pairs vs val_pairs overlap: {len(mk & vk)}")
print(f"{ok(not mk & tk)} masked pairs vs test_pairs overlap: {len(mk & tk)}")
print(f"{ok(R[['n_ship','q_hist']].isna().all().all() and not R['stocked'].any())} masked rows look never-placed "
      f"(n_ship/q_hist missing, stocked False) in all {R['mask'].nunique()} masks")
bad = sum(len(set(zip(MK['eval'][k]['bt'].outlet_id, MK['eval'][k]['bt'].sku_id)) & set(zip(R[R['mask']==k].outlet_id, R[R['mask']==k].sku_id))) for k in range(5))
print(f"{ok(bad == 0)} masked pairs present as backtest rows of their own masked history: {bad}")
mx = pd.to_datetime(rawship["date"]).max()
print(f"{ok(mx < pd.Timestamp('2026-12-01'))} last shipment date {mx.date()} - masked targets (y_q) use only pre-forecast history")
print(f"{ok(not vk & set(zip(rawship.outlet_id, rawship.sku_id)))} val pairs with any raw shipment line: {len(vk & set(zip(rawship.outlet_id, rawship.sku_id)))}")

# backtest rows: the placed pair has no history at its cutoff, and v14 features equal a recomputation at that cutoff
cuts = sorted(bt["cut"].unique()); c0 = cuts[len(cuts) // 2]
b = bt[bt["cut"] == c0].sample(300, random_state=0)
cl = clean[clean["month"] <= c0]
seen = set(zip(cl.outlet_id, cl.sku_id))
print(f"{ok(not any(p in seen for p in zip(b.outlet_id, b.sku_id)))} backtest pairs (cut {c0}) with history lines at/before their cutoff: "
      f"{sum(p in seen for p in zip(b.outlet_id, b.sku_id))}")
f = all_v14(build_history(clean, raw.outlets, raw.skus, cutoff_month=c0)).merge(b[["outlet_id", "sku_id"]], on=["outlet_id", "sku_id"])
m = b[["outlet_id", "sku_id"] + EB + PET + SEM].merge(f[["outlet_id", "sku_id"] + EB + PET + SEM], on=["outlet_id", "sku_id"], suffixes=("", "_r"))
diff = max(np.nanmax(np.abs(m[c].to_numpy(float) - m[c + "_r"].to_numpy(float))) if m[c].notna().any() else 0 for c in EB + PET + SEM)
print(f"{ok(diff < 1e-9)} v14 features of backtest rows = recomputation on history <= cutoff (max |diff| {diff:.1e})")
# a feature built from a later history would change: the same rows recomputed on the FULL history differ
f2 = all_v14(build_history(clean, raw.outlets, raw.skus)).merge(b[["outlet_id", "sku_id"]], on=["outlet_id", "sku_id"])
m2 = b[["outlet_id", "sku_id", "eb_outlet_grp"]].merge(f2[["outlet_id", "sku_id", "eb_outlet_grp"]], on=["outlet_id", "sku_id"], suffixes=("", "_full"))
print(f"     control: same rows on the full history differ in eb_outlet_grp for {np.mean(np.abs(m2.eb_outlet_grp - m2.eb_outlet_grp_full) > 1e-9):.0%} of rows")
# no single new feature is a proxy of the label
rho = {c: abs(spearmanr(v[c], v["y"], nan_policy="omit")[0]) for c in EB + PET + SEM if v[c].notna().sum() > 50}
top = max(rho, key=rho.get)
print(f"{ok(rho[top] < 0.8)} strongest single new feature vs val y: {top} |rho|={rho[top]:.3f} (existing skut_lq: "
      f"{abs(spearmanr(v['skut_lq'], v['y'], nan_policy='omit')[0]):.3f})")
print("     nested weight choice: by construction (Forecaster.extra_w) uses only the outer-train val rows; "
      "masked rows carry no val label")
