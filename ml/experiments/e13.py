"""v1.4 step 2: quick screen of H1-H3 (run after prep_v14.py). LightGBM, 1 seed, production params, same 5 folds.

Pre-registered before running (12.12.2026):
  Reference  = production LightGBM features (v1.1 part of v1.3), 1 seed.  Noise floor = the same model with seeds 43/44.
  H1 masked pairs as extra labels: rows of masks 0-9 (30 % of stocked pairs, features on history WITHOUT the pair),
     flag is_mask = 1, target y_q (steady-state rate) or y_23 (months 2-3, intro-type pairs), weight w in {0.02, 0.05, 0.1}.
     The weight is also chosen by NESTED CV (inner GroupKFold(4) on the outer-train val rows) -> "H1 nested".
  H2 empirical-Bayes hierarchy: +EB features; EB prediction alone (no training on val, history only).
  H3 group ablation (no univariate filtering): +RR (order/reorder), +PET (pet interest), +SEM (SKU semantics),
     +ALL v14, and ALL minus each group.
  Finalist rule (screen): delta LogMAE <= -0.002 vs reference AND better than the seed-noise floor AND 4/5 folds better.
  Every variant reports LogMAE, WAPE, new outlets, pet food, S2 proxy (k=6, production thresholds), S3 utility and
  Precision@5/10/15 on val OOF (ranking only among each rep's val pairs).
D. Risk for S3 from LGBM/CatBoost disagreement (e11.pkl OOF, no training): residual scenarios conditional on the
   disagreement tercile vs production scenarios (per group) -> Brier of P(sell 1 min_pack in 2 months), utility, P@K.
Run: cd ml/experiments; EXP_CACHE=cache_v14.pkl python e13.py
"""
import os
os.environ.setdefault("EXP_CACHE", "cache_v14.pkl")
from harness import *
from ml.segmentation import categories as seg
from v14_features import EB, RR, PET, SEM

T0 = time.time()
MK = pickle.load(open("masks.pkl", "rb"))["rows"]
MK = MK.assign(is_bt=0)
is_new = v["is_new"].to_numpy() == 1
pet = np.array([g.startswith("Корм") for g in grp])
price = v["price_kzt"].to_numpy(float); mp = v["min_pack"].to_numpy(float); y = v["y"].to_numpy()
rep_id = v["outlet_id"].map(raw.outlets.set_index("outlet_id")["rep_id"]).astype(str).to_numpy()
succ = 2 * y >= mp; U1 = np.where(succ, y * price, -mp * price)
outl = v["outlet_id"].to_numpy()

# production category thresholds (k = 6) for the S2 proxy: fixed, from the v1.3 grid
G = pd.read_parquet(config.ARTIFACTS / "pairs.parquet", columns=["outlet_id", "sku_id", "pred_units", "stocked", "type"])
G["is_key_account"] = G["outlet_id"].map(raw.outlets.set_index("outlet_id")["is_key_account"]).to_numpy()
G["sku_id"] = G["sku_id"].astype(str)
TH6 = seg.thresholds(G, "pred_units", 6)

def fit_pred(feats, tr, te, seed, extra=None, w_extra=0.0, Xv=None, Xb=None):
    X = [Xv.iloc[tr], Xb]; Y = [ly[tr], yb]; W = [np.ones(len(tr)), np.full(len(Xb), F.BT_WEIGHT)]
    if extra is not None and w_extra > 0:
        X.append(extra[0]); Y.append(extra[1]); W.append(np.full(len(extra[1]), w_extra))
    m = lgb.LGBMRegressor(**F.PARAMS, random_state=seed).fit(pd.concat(X), np.concatenate(Y), sample_weight=np.concatenate(W))
    return m.predict(Xv.iloc[te])

def oof(feats, seed=config.SEED, extra=None, w=0.0):
    Xv, Xb = prep(v, feats), prep(bt, feats)
    ex = None if extra is None else (prep(extra[0], feats), extra[1])
    p = np.zeros(len(v))
    for tr, te in folds:
        p[te] = fit_pred(feats, tr, te, seed, ex, w, Xv, Xb)
    return p

def scen(pl):
    r_ = ly - pl; Pp, EV = np.zeros(len(v)), np.zeros(len(v))
    for tr, te in folds:
        for g in np.unique(grp[te]):
            ii = te[grp[te] == g]; rr_ = r_[tr][grp[tr] == g]
            Yy = np.expm1(pl[ii, None] + rr_[None, :]).clip(0); s = 2 * Yy >= mp[ii, None]
            Pp[ii] = s.mean(1); EV[ii] = np.where(s, Yy * price[ii, None], -mp[ii, None] * price[ii, None]).mean(1)
    return Pp, EV

def recs(score_, ok, K):
    sel = []
    for r_ in np.unique(rep_id):
        ii = np.where((rep_id == r_) & ok)[0]; sel.extend(ii[np.argsort(-score_[ii])][:K])
    return np.array(sel, int)

def boot(d, n=1000, seed=42):
    rng = np.random.default_rng(seed); ug = np.unique(outl); ix = {g: np.where(outl == g)[0] for g in ug}
    s = np.array([d[np.concatenate([ix[g] for g in rng.choice(ug, len(ug))])].mean() for _ in range(n)])
    return np.percentile(s, 2.5), np.percentile(s, 97.5)

ROWS, REF = [], None
def report(name, p, t, note=""):
    global REF
    ae = np.abs(p - ly); s = score(np.expm1(p).clip(0), v["y"])
    vv = v[["sku_id", "group", "is_key_account", "y"]].copy(); vv["sku_id"] = vv["sku_id"].astype(str)
    vv["c6"] = seg.assign(vv, pd.Series(np.expm1(p).clip(0)), TH6, 6)
    Pp, EV = scen(p); ok = (EV > 0) & (Pp >= 0.5)
    r = dict(variant=name, logmae=ae.mean(), wape=s["wape"], new=ae[is_new].mean(), pet=ae[pet].mean(), s2_k6=seg.s2_proxy(vv, "c6"))
    for K in (5, 10, 15):
        sel = recs(EV, ok, K); r[f"P@{K}"] = succ[sel].mean()
        if K == 15: r["n15"], r["util15_M"], r["frozen15_M"] = len(sel), U1[sel].sum() / 1e6, (mp[sel] * price[sel])[~succ[sel]].sum() / 1e6
    if REF is None:
        REF = p; r.update(d=0.0, lo=0.0, hi=0.0, folds="-")
    else:
        d = ae - np.abs(REF - ly); lo, hi = boot(d)
        r.update(d=d.mean(), lo=lo, hi=hi, folds=f"{sum(d[te].mean() < 0 for _, te in folds)}/5")
    r["sec"] = round(t); r["note"] = note; ROWS.append(r)
    print(f"{name:34s} LogMAE {r['logmae']:.4f} d {r['d']:+.4f} [{r['lo']:+.4f},{r['hi']:+.4f}] {r['folds']} | WAPE {r['wape']:.3f} "
          f"new {r['new']:.3f} pet {r['pet']:.3f} S2 {r['s2_k6']:.4f} P@5/10/15 {r['P@5']:.3f}/{r['P@10']:.3f}/{r['P@15']:.3f} "
          f"util {r['util15_M']:.2f}M n15 {r['n15']} | {t:.0f}s {note}", flush=True)
    return p

def run(name, feats, **kw):
    t = time.time(); p = oof(feats, **kw); return report(name, p, time.time() - t)

BASE = F.FEATURES
print(f"val {len(v)}, folds 5, masked rows {len(MK)} (y_23 available {MK['y_23'].notna().sum()})  [{time.time()-T0:.0f}s]\n")
# ---- reference + seed-noise floor
p_ref = run("REF  LightGBM prod features s42", BASE)
for s in (43, 44):
    t = time.time(); report(f"noise: same model seed {s}", oof(BASE, seed=s), time.time() - t)

# ---- H2 empirical Bayes
eb_alone = v["eb_pred"].to_numpy()
report("H2  EB prediction alone (no val)", eb_alone, 0)
run("H2  + EB features", BASE + EB)

# ---- H3 group ablation (add-one, all, drop-one)
for nm, gset in (("RR", RR), ("PET", PET), ("SEM", SEM)):
    run(f"H3  + {nm}", BASE + gset)
ALL = EB + RR + PET + SEM
run("H2+H3  + ALL v14", BASE + ALL)
for nm, gset in (("EB", EB), ("RR", RR), ("PET", PET), ("SEM", SEM)):
    run(f"H2+H3  ALL minus {nm}", BASE + [c for c in ALL if c not in gset])

# ---- H1 masked pairs as extra labels
FM = BASE + ["is_mask"]
v["is_mask"] = 0; bt["is_mask"] = 0; MK["is_mask"] = 1
for tgt in ("y_q", "y_23"):
    M_ = MK[MK[tgt].notna()]
    for w in (0.02, 0.05, 0.1):
        t = time.time(); p = oof(FM, extra=(M_, np.log1p(M_[tgt].to_numpy())), w=w)
        report(f"H1  masked {tgt} w={w}", p, time.time() - t, f"n_extra={len(M_)}")

# nested weight choice (target y_q): inner GroupKFold(4) on the outer-train val rows only
t = time.time(); M_ = MK[MK["y_q"].notna()]; Xm, Ym = prep(M_, FM), np.log1p(M_["y_q"].to_numpy())
Xv, Xb = prep(v, FM), prep(bt, FM); p = np.zeros(len(v)); chosen = []
for tr, te in folds:
    inner = list(GroupKFold(4).split(tr, groups=outl[tr])); best = None
    for w in (0.0, 0.02, 0.05, 0.1):
        e = []
        for a, b in inner:
            pi = fit_pred(FM, tr[a], tr[b], config.SEED, (Xm, Ym), w, Xv, Xb); e.append(np.abs(pi - ly[tr[b]]).sum())
        e = sum(e) / len(tr)
        best = (e, w) if best is None or e < best[0] else best
    chosen.append(best[1]); p[te] = fit_pred(FM, tr, te, config.SEED, (Xm, Ym), best[1], Xv, Xb)
report("H1  masked y_q, nested weight", p, time.time() - t, f"weights per fold {chosen}")

pd.DataFrame(ROWS).to_csv("e13_screen.csv", index=False)

# ============================================================================ D. disagreement as an S3 risk signal
print(f"\nD. LGBM/CatBoost disagreement as S3 risk input (e11.pkl OOF, v1.3 prediction)  [{time.time()-T0:.0f}s]")
R = pickle.load(open("e11.pkl", "rb"))
p13 = np.where(is_new, R["lgb_nb"], 0.5 * R["lgb"] + 0.5 * R["cat"]); dis = np.abs(R["lgb"] - R["cat"])
def scen_by(pl, key):
    r_ = ly - pl; Pp, EV = np.zeros(len(v)), np.zeros(len(v))
    for tr, te in folds:
        for g in np.unique(key[te]):
            ii = te[key[te] == g]; rr_ = r_[tr][key[tr] == g]
            if len(rr_) < 30: rr_ = r_[tr][grp[tr] == grp[ii[0]]]
            Yy = np.expm1(pl[ii, None] + rr_[None, :]).clip(0); s = 2 * Yy >= mp[ii, None]
            Pp[ii] = s.mean(1); EV[ii] = np.where(s, Yy * price[ii, None], -mp[ii, None] * price[ii, None]).mean(1)
    return Pp, EV
# tercile cut points from the training fold only
key_d = np.empty(len(v), dtype=object)
for tr, te in folds:
    q1, q2 = np.quantile(dis[tr], [1 / 3, 2 / 3]); tt = np.digitize(dis[te], [q1, q2]); key_d[te] = [f"{g}|{k}" for g, k in zip(grp[te], tt)]
for nm, key in (("production scenarios (group)", grp), ("group x disagreement tercile", key_d)):
    Pp, EV = scen_by(p13, key); ok = (EV > 0) & (Pp >= 0.5)
    out = [f"Brier {np.mean((Pp - succ) ** 2):.4f}"]
    for K in (5, 10, 15):
        sel = recs(EV, ok, K); out.append(f"P@{K} {succ[sel].mean():.3f} util {U1[sel].sum()/1e6:.2f}M n {len(sel)} frozen {(mp[sel]*price[sel])[~succ[sel]].sum()/1e6:.2f}M")
    print(f"  {nm:32s} " + " | ".join(out))
print("total", round(time.time() - T0))
