"""v1.4 stage 1: independent audit + error investigation of v1.3. NO model training.

Uses: raw CSVs, the shared feature cache (prep.py / prep_nb.py) and the saved main-split OOF predictions of e11.py
(lgb = production LightGBM 5 seeds, cat = CatBoost 3 seeds, lgb_nb = LightGBM + peer features 5 seeds;
v1.3 = new outlets -> lgb_nb, others -> 0.5 lgb + 0.5 cat). The pipeline's own v1.3 uses CatBoost with 1 seed
(LogMAE 0.4891 vs 0.4889 here) - the difference is irrelevant for an error analysis.

Run: cd ml/experiments; EXP_CACHE=cache_nb.pkl python a1_audit.py > a1_audit.txt
"""
import os
os.environ.setdefault("EXP_CACHE", "cache_nb.pkl")
import json, re
from harness import *
from scipy.stats import spearmanr

D = config.DATA
pd.set_option("display.width", 220); pd.set_option("display.max_columns", 40)
R = pickle.load(open("e11.pkl", "rb"))
is_new = v["is_new"].to_numpy() == 1
P = {"baseline": np.log1p(C["base_val"]), "v1.1": R["lgb"], "v1.3": np.where(is_new, R["lgb_nb"], 0.5 * R["lgb"] + 0.5 * R["cat"])}
pred = P["v1.3"]; res = ly - pred; ae = np.abs(res)          # res > 0: under-prediction
def H(t): print(f"\n{'=' * 100}\n{t}\n{'=' * 100}")

# ---------------------------------------------------------------------------------------------------------
H("A. val / test structure")
val, test = pd.read_csv(D / "val_pairs.csv"), pd.read_csv(D / "test_pairs.csv")
out = pd.read_csv(D / "outlets.csv"); skus = pd.read_csv(D / "skus.csv")
vo, to = set(val.outlet_id), set(test.outlet_id)
print(f"val pairs {len(val)}, outlets {len(vo)}; test pairs {len(test)}, outlets {len(to)}; overlap outlets {len(vo & to)}")
print(f"pairs per outlet: val mean {len(val)/len(vo):.2f}, test mean {len(test)/len(to):.2f}; outlets total {len(out)}; in neither: {len(set(out.outlet_id) - vo - to)}")
vt = pd.concat([val.assign(s="val"), test.assign(s="test")]).merge(out, on="outlet_id").merge(skus[["sku_id", "group"]], on="sku_id")
vt["new"] = vt["opened_at"].notna()
for col in ("type", "group", "locality", "new", "is_key_account"):
    print(f"\n{col}:\n", pd.crosstab(vt[col], vt["s"], normalize="columns").round(3).to_string())
print("\nval pairs per SKU min/median/max:", val.groupby("sku_id").size().agg(["min", "median", "max"]).tolist(),
      " test:", test.groupby("sku_id").size().agg(["min", "median", "max"]).tolist())
print("reps in val:", out.set_index("outlet_id").loc[list(vo), "rep_id"].nunique(), " in test:", out.set_index("outlet_id").loc[list(to), "rep_id"].nunique())

# ---------------------------------------------------------------------------------------------------------
H("B. pet food val pairs: positive months of OTHER SKUs of the group at the outlet (raw monthly vs clean history)")
raw_m = pd.read_csv(D / "shipments_monthly.csv")
cln = C["clean"]
cln_m = cln.groupby(["outlet_id", "sku_id", "month"])["units"].sum().reset_index()
gmap = skus.set_index("sku_id")["group"]
def other_sku_months(monthly, pairs):
    m = monthly[monthly["units"] > 0].copy(); m["group"] = m["sku_id"].map(gmap)
    pm = m.groupby(["outlet_id", "group", "sku_id"])["month"].nunique().rename("pm").reset_index()
    rows = pairs.merge(pm, on=["outlet_id", "group"], how="left", suffixes=("", "_o"))
    rows = rows[rows["sku_id_o"] != rows["sku_id"]]
    mx = rows.groupby(["outlet_id", "sku_id"])["pm"].max()
    return pairs.set_index(["outlet_id", "sku_id"]).index.map(mx).fillna(0).astype(int).to_numpy()
vp = val.merge(skus[["sku_id", "group"]], on="sku_id")
pet_name = [g for g in skus.group.unique() if g.lower().startswith("корм")][0]
def bucket(x): return np.select([x == 0, x == 1, x <= 7], ["0", "1", "2-7"], "8-12")
for name, mm in (("raw shipments_monthly.csv", raw_m), ("clean history", cln_m)):
    vp[f"mx_{name[:3]}"] = other_sku_months(mm, vp)
pv = vp[vp.group == pet_name].copy()
for name in ("raw", "cle"):
    pv["b"] = bucket(pv[f"mx_{name}"])
    print(f"\n{name}:", pv.groupby("b")["units_per_month"].agg(n="size", median="median", mean="mean").round(2).to_string())
print("pairs whose bucket differs raw vs clean:", int((bucket(pv["mx_raw"]) != bucket(pv["mx_cle"])).sum()))
# same statistic for every group (clean history) and the v1.3 error per bucket
vp["b"] = bucket(vp["mx_cle"]); vp["ae"] = ae; vp["res"] = res
print("\nall groups, clean history: bucket -> n, median y, v1.3 |err|, mean residual (y-pred, log)")
print(vp.groupby(["group", "b"]).agg(n=("ae", "size"), y_med=("units_per_month", "median"), mae=("ae", "mean"), bias=("res", "mean")).round(3).to_string())

# ---------------------------------------------------------------------------------------------------------
H("C. official baseline recomputed by executing starter.ipynb code cells (no submission written)")
nb = json.load(open(config.ROOT / "xcelerate-metrix-case" / "starter.ipynb", encoding="utf-8"))
cells = ["".join(c["source"]) for c in nb["cells"] if c["cell_type"] == "code"]
ns = {}
for code in cells[:8]:             # setup ... self_check(val); stops before the plan & file-writing cells
    code = code.replace('DATA = Path("data")', f'DATA = Path(r"{D}")')
    if "OUT.mkdir" in code or "to_csv" in code:
        continue
    exec(compile(code, "starter", "exec"), ns)
sv = ns["predict"](val)
print("starter self_check on val:", ns["self_check"](sv, val["units_per_month"]))
print(f"starter LogMAE {np.mean(np.abs(np.log1p(np.clip(sv, 0, None)) - np.log1p(val.units_per_month))):.4f}; "
      f"our OfficialBaseline identical: {np.allclose(sv, C['base_val'])}; max abs diff {np.max(np.abs(sv - C['base_val'])):.2e}")

# ---------------------------------------------------------------------------------------------------------
H("D. v1.3 OOF errors: totals, bias, contribution by segment")
for k, p in P.items():
    print(f"{k:9s} LogMAE {np.mean(np.abs(ly - p)):.4f}  mean residual (y-pred) {np.mean(ly - p):+.3f}")
o = v[["outlet_id", "sku_id", "y", "group", "type", "is_new", "is_key_account", "months_active", "n_group_stocked",
       "gshare_own", "order_interval_days", "n_deliveries", "knn_rate", "skut_pen", "min_pack", "price_kzt", "log_units_month"]].copy()
o["sku_id"] = o["sku_id"].astype(str); o["ae"] = ae; o["res"] = res; o["pred_u"] = np.expm1(pred)
o["grp_hist"] = vp["b"].to_numpy()
o["age"] = np.where(is_new, "new", "old")
o["ma_bin"] = pd.cut(o["months_active"], [-1, 3, 6, 9, 12], labels=["≤3", "4-6", "7-9", "10-12"]).astype(str)
o["rhythm"] = pd.qcut(o["order_interval_days"].rank(method="first"), 4, labels=["Q1 frequent", "Q2", "Q3", "Q4 rare"]).astype(str)
o["related"] = np.where(o["n_group_stocked"] > 0, "group stocked", np.where(o["gshare_own"] > 0, "group shipped once", "no group"))
o["y_bin"] = pd.cut(o["y"], [-0.1, 0.01, 2.5, 5, 10, 20, 1e9], labels=["0", "<2.5", "2.5-5", "5-10", "10-20", ">20"]).astype(str)
tot = ae.sum()
def seg(col):
    t = o.groupby(col).agg(n=("ae", "size"), logmae=("ae", "mean"), bias=("res", "mean"), share_err=("ae", lambda x: x.sum() / tot))
    t["share_pairs"] = t["n"] / len(o)
    print(f"\n-- by {col} (bias = mean(y - pred) in log; > 0 under-prediction)\n" + t.round(3).to_string())
for col in ("group", "type", "age", "ma_bin", "rhythm", "related", "grp_hist", "y_bin", "sku_id"):
    seg(col)

H("E. 100 largest |log error| of v1.3")
top = o.sort_values("ae", ascending=False).head(100)
print("under-predicted:", int((top.res > 0).sum()), " over-predicted:", int((top.res < 0).sum()), f" share of total error {top.ae.sum()/tot:.3f}")
for col in ("group", "type", "age", "related", "y_bin", "grp_hist"):
    print(f"{col}: " + ", ".join(f"{k}={v}" for k, v in top[col].value_counts().items()))
print(top.head(15)[["outlet_id", "sku_id", "group", "type", "age", "y", "pred_u", "res", "related", "grp_hist"]].round(2).to_string())

# ---------------------------------------------------------------------------------------------------------
H("F. candidate signals: Spearman of OOF residual (y - pred) with history features NOT used by v1.3")
clean = cln[cln["month"] <= "2026-11"].copy()
sales = clean[~clean["is_return"]]
sales = sales.merge(skus[["sku_id", "group", "min_pack"]], on="sku_id")
END = clean["date"].max()
# outlet level
od = sales[["outlet_id", "date"]].drop_duplicates()
ofeat = pd.DataFrame({
    "active_order_months": sales.groupby("outlet_id")["month"].nunique(),
    "visits_per_month": od.groupby("outlet_id").size() / clean.groupby("outlet_id")["month"].nunique(),
    "days_since_last_order": (END - od.groupby("outlet_id")["date"].max()).dt.days,
})
# outlet x group
sg = sales.groupby(["outlet_id", "group", "sku_id"]).agg(n_ord=("date", "nunique"), first=("date", "min"), months=("month", "nunique"),
                                                         units=("units", "sum"), packs=("units", lambda x: 0)).reset_index()
pk = sales.assign(pk=sales["units"] / sales["min_pack"]).groupby(["outlet_id", "group"])["pk"].mean().rename("avg_packs_per_line")
g2 = sg.groupby(["outlet_id", "group"]).agg(grp_skus=("sku_id", "size"), grp_repeat_rate=("n_ord", lambda x: (x >= 2).mean()),
                                             grp_single_ratio=("n_ord", lambda x: (x == 1).mean()), grp_max_months=("months", "max"),
                                             grp_mean_months=("months", "mean"))
lastg = sales.groupby(["outlet_id", "group"])["date"].max().rename("last_g")
firstg = sales.groupby(["outlet_id", "group"])["date"].min().rename("first_g")
g2 = g2.join(pk).join(lastg).join(firstg)
g2["days_since_last_group_order"] = (END - g2["last_g"]).dt.days
g2["group_tenure_days"] = (END - g2["first_g"]).dt.days
ret = clean.merge(skus[["sku_id", "group"]], on="sku_id")
rr = ret.groupby(["outlet_id", "group"]).apply(lambda d: -d.loc[d.is_return, "units"].sum() / max(d.loc[~d.is_return, "units"].sum(), 1),
                                               include_groups=False).rename("group_return_ratio")
g2 = g2.join(rr)
rec = sales[sales["date"] > END - pd.Timedelta(days=90)].groupby(["outlet_id", "group"])["units"].sum().rename("g_units_90d")
g2 = g2.join(rec)
g2["recent_vs_hist"] = np.log1p(g2["g_units_90d"].fillna(0) / 3) - np.log1p(
    sg.groupby(["outlet_id", "group"])["units"].sum() / ofeat["active_order_months"].reindex(g2.index.get_level_values(0)).to_numpy())
f = o[["outlet_id", "sku_id", "group"]].merge(ofeat, left_on="outlet_id", right_index=True, how="left") \
       .merge(g2.reset_index(), on=["outlet_id", "group"], how="left")
f["grp_cens_months"] = f["grp_max_months"] / f["active_order_months"]       # group months relative to observed months (censoring)
cand = ["active_order_months", "visits_per_month", "days_since_last_order", "grp_skus", "grp_repeat_rate", "grp_single_ratio",
        "grp_max_months", "grp_mean_months", "grp_cens_months", "avg_packs_per_line", "days_since_last_group_order",
        "group_tenure_days", "group_return_ratio", "recent_vs_hist"]
# existing model features for reference
exist = ["months_active", "n_group_stocked", "gshare_own", "knn_rate", "skut_pen", "log_units_month", "order_interval_days"]
dis = np.abs(R["lgb"] - R["cat"])
rows = []
for c in cand + exist:
    x = (f[c] if c in f else o[c]).to_numpy(dtype=float)
    m = ~np.isnan(x)
    r_all = spearmanr(x[m], res[m])[0]
    r_pet = spearmanr(x[m & (o.group.to_numpy() == pet_name)], res[m & (o.group.to_numpy() == pet_name)])[0]
    r_y = spearmanr(x[m], ly[m])[0]
    rows.append((c, "new" if c in cand else "in model", m.mean(), r_all, r_pet, r_y))
print(pd.DataFrame(rows, columns=["feature", "status", "coverage", "rho(res) all", "rho(res) pet", "rho(y) all"]).round(3).to_string())
print(f"\nLGBM-CatBoost disagreement vs |error|: rho={spearmanr(dis, ae)[0]:.3f}; vs residual: rho={spearmanr(dis, res)[0]:.3f}")
q = pd.qcut(dis, 4, labels=False)
print("v1.3 |err| by disagreement quartile:", [round(float(ae[q == i].mean()), 3) for i in range(4)])

# residual permutation-free check: does the group-history bucket explain residual after the model?
print("\nmean residual by grp_max_months (clean, all groups):")
f["res"] = res; f["ae"] = ae
print(f.assign(b=bucket(f["grp_max_months"].fillna(0).to_numpy())).groupby(["b"]).agg(n=("res", "size"), bias=("res", "mean"), mae=("ae", "mean")).round(3).to_string())

# ---------------------------------------------------------------------------------------------------------
H("G. val vs test feature shift (grid features, no labels): standardized mean difference")
grid_ = C["grid"]; tg = test.merge(grid_, on=["outlet_id", "sku_id"], how="left")
rows = []
for c in ["months_active", "is_new", "is_key_account", "log_units_month", "n_skus", "n_group_stocked", "gshare_own", "skut_lq",
          "knn_lq", "knn_rate", "oe", "intro_t_lq", "area_m2", "order_interval_days", "nb_dt_slq"]:
    a, b = v[c].astype(float), tg[c].astype(float)
    sd = np.sqrt((a.var() + b.var()) / 2)
    rows.append((c, a.mean(), b.mean(), (b.mean() - a.mean()) / sd if sd > 0 else 0))
print(pd.DataFrame(rows, columns=["feature", "val mean", "test mean", "SMD"]).round(3).to_string())
tg["mx"] = other_sku_months(cln_m, test.merge(skus[["sku_id", "group"]], on="sku_id"))
tg["group_"] = tg["sku_id"].map(gmap)
print("\ngroup-history bucket share, val vs test (pet food):")
print(pd.concat([pd.Series(bucket(pv["mx_cle"])).value_counts(normalize=True).rename("val"),
                 pd.Series(bucket(tg.loc[tg.group_ == pet_name, "mx"].to_numpy())).value_counts(normalize=True).rename("test")], axis=1).round(3).to_string())
print("ever shipped (raw) among val/test pairs:", int(val.merge(raw_m[["outlet_id", "sku_id"]].drop_duplicates()).shape[0]),
      int(test.merge(raw_m[["outlet_id", "sku_id"]].drop_duplicates()).shape[0]))

# ---------------------------------------------------------------------------------------------------------
H("H. SKU fields: name parsing quality")
sk = skus.copy()
sz = sk["name"].str.extract(r"(\d+(?:[.,]\d+)?)\s*(г|кг|л|мл|шт)\b")
sk["size"] = sz[0].str.replace(",", ".").astype(float); sk["unit"] = sz[1]
sk["size_kg_or_l"] = np.where(sk.unit.isin(["г", "мл"]), sk["size"] / 1000, sk["size"])
sk["weight_vs_name"] = (sk["weight_kg"] / sk["size_kg_or_l"]).round(2)
sk["price_per_kg_l"] = (sk["price_kzt"] / sk["size_kg_or_l"]).round(0)
sk["pack_cost"] = sk["price_kzt"] * sk["min_pack"]
sk["rel_price_in_group"] = (np.log(sk["price_per_kg_l"]) - np.log(sk.groupby("group")["price_per_kg_l"].transform("median"))).round(2)
print(sk[["sku_id", "name", "group", "price_kzt", "weight_kg", "min_pack", "size", "unit", "weight_vs_name", "price_per_kg_l", "pack_cost", "rel_price_in_group"]].to_string())
print("names without parsable size:", sk["size"].isna().sum())
e = o.groupby("sku_id").agg(mae=("ae", "mean"), bias=("res", "mean"), y_med=("y", "median")).join(sk.set_index("sku_id")[["pack_cost", "rel_price_in_group", "min_pack"]])
print("\nSKU-level rho(bias, pack_cost)=%.3f rho(bias, rel_price)=%.3f rho(mae, pack_cost)=%.3f" % (
    spearmanr(e.bias, e.pack_cost)[0], spearmanr(e.bias, e.rel_price_in_group)[0], spearmanr(e.mae, e.pack_cost)[0]))

# ---------------------------------------------------------------------------------------------------------
H("I. recommendation quality on val OOF (per rep, ranking only among that rep's val pairs)")
price = v["price_kzt"].to_numpy(float); mp = v["min_pack"].to_numpy(float); y = v["y"].to_numpy()
rep_id = v["outlet_id"].map(raw.outlets.set_index("outlet_id")["rep_id"]).astype(str).to_numpy()
succ = 2 * y >= mp
def scen(pl):
    r_ = ly - pl; Pp, EV = np.zeros(len(v)), np.zeros(len(v))
    for tr, te in folds:
        for g in np.unique(grp[te]):
            ii = te[grp[te] == g]; rr_ = r_[tr][grp[tr] == g]
            Y = np.expm1(pl[ii, None] + rr_[None, :]).clip(0); s = 2 * Y >= mp[ii, None]
            Pp[ii] = s.mean(1); EV[ii] = np.where(s, Y * price[ii, None], -mp[ii, None] * price[ii, None]).mean(1)
    return Pp, EV
print(f"val pairs per rep: min {pd.Series(rep_id).value_counts().min()}, median {pd.Series(rep_id).value_counts().median():.0f}, "
      f"max {pd.Series(rep_id).value_counts().max()}; base success rate (any pair) {succ.mean():.3f}")
U1 = np.where(succ, y * price, -mp * price)
strat = {}
bu = C["base_val"]; strat["baseline (starter rule)"] = (bu * price, 2 * bu >= mp)
for k in ("v1.1", "v1.3"):
    Pp, EV = scen(P[k]); strat[f"{k} EV, p>=0.5"] = (EV, (EV > 0) & (Pp >= 0.5))
rows = []
for K in (5, 10, 15):
    for name, (sc, ok) in strat.items():
        sel = []
        for r_ in np.unique(rep_id):
            ii = np.where((rep_id == r_) & ok)[0]; sel.extend(ii[np.argsort(-sc[ii])][:K])
        sel = np.array(sel, int)
        fail = ~succ[sel]
        rows.append(dict(K=K, strategy=name, n_recs=len(sel), precision=succ[sel].mean(), utility_M=U1[sel].sum() / 1e6,
                         fail_share=fail.mean(), frozen_cost_M=(mp[sel] * price[sel])[fail].sum() / 1e6))
print(pd.DataFrame(rows).round(3).to_string())
print("(precision@K = share of recommended pairs that sell one min_pack in 2 months; frozen cost = min_pack x price of failures;"
      " utility = 1-month value of successes minus frozen cost)")
