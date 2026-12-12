"""v1.4 experimental features. Everything is computed from a History (shipments up to its cutoff) only.

H2  eb_*   regularised hierarchical demand model (empirical Bayes):
           log rate = SKU prior + type x SKU + district x group + outlet (shrunk to type + log-area prior) + outlet x group
H3a rr_*   order / reorder behaviour of the outlet in the product group and overall (censoring-aware: rates per observed month)
H3b pet_*  pet-food interest: same-animal / other-animal / any pet demand, number of pet SKUs
H3c sem_*  product semantics parsed from SKU names by fixed rules (animal, form, pack size, price per kg/l, pack cost, relative price)
"""
from __future__ import annotations

import re

import numpy as np
import pandas as pd

from ml.features.history import History

# ----------------------------------------------------------------------------- product semantics (rules, no manual fixes)
def sku_semantics(skus: pd.DataFrame) -> pd.DataFrame:
    s = skus[["sku_id", "name", "group", "price_kzt", "weight_kg", "min_pack"]].copy()
    n = s["name"].str.lower()
    sz = n.str.extract(r"(\d+(?:[.,]\d+)?)\s*(г|кг|л|мл)\b")
    size = sz[0].str.replace(",", ".").astype(float)
    s["sem_size_kg_l"] = np.where(sz[1].isin(["г", "мл"]), size / 1000, size)
    s["sem_price_per_kg_l"] = s["price_kzt"] / s["sem_size_kg_l"]
    s["sem_pack_cost"] = s["price_kzt"] * s["min_pack"]
    s["sem_rel_price"] = np.log(s["sem_price_per_kg_l"]) - np.log(s.groupby("group")["sem_price_per_kg_l"].transform("median"))
    s["sem_rel_size"] = np.log(s["sem_size_kg_l"]) - np.log(s.groupby("group")["sem_size_kg_l"].transform("median"))
    # pet food: animal and form (litter is a cat product); premium flag from the name
    s["sem_animal"] = np.select([n.str.contains("кош"), n.str.contains("соб")], [1, 2], 0)   # 0 none, 1 cat, 2 dog
    s["sem_form"] = np.select([n.str.contains("сух"), n.str.contains("влаж"), n.str.contains("лакомств"), n.str.contains("наполнит")],
                              [1, 2, 3, 4], 0)
    s["sem_premium"] = n.str.contains("премиум").astype(int)
    return s[["sku_id"] + [c for c in s.columns if c.startswith("sem_")]]


# ----------------------------------------------------------------------------- empirical Bayes shrinkage helpers
def _eb_level(r: pd.Series, key: pd.Series, prior: pd.Series | None = None):
    """Shrunk mean of residual r per key (method-of-moments variance components). Returns (effect per key, k)."""
    df = pd.DataFrame({"r": r.to_numpy(), "k": key.to_numpy()})
    g = df.groupby("k")["r"].agg(["mean", "size", "var"])
    sw2 = float(np.nanmean(g["var"])) if g["var"].notna().any() else float(df["r"].var())
    pr = prior.reindex(g.index).fillna(0.0) if prior is not None else 0.0
    dev = g["mean"] - pr
    sb2 = max(float(np.var(dev) - np.mean(sw2 / g["size"])), 1e-4)
    k = sw2 / sb2
    eff = pr + dev * g["size"] / (g["size"] + k)
    return eff, k


def eb_features(h: History) -> pd.DataFrame:
    o = h.outlets.set_index("outlet_id")
    area = o["area_m2"].fillna(o.groupby("type")["area_m2"].transform("median")).fillna(o["area_m2"].median())
    st = h.pairs[h.pairs["n_ship"] >= 2][["outlet_id", "sku_id", "lq", "group"]].copy()
    st = st.merge(o[["type", "district"]], left_on="outlet_id", right_index=True)
    mu = st.groupby("sku_id")["lq"].mean()
    st["r"] = st["lq"] - st["sku_id"].map(mu)
    e_ts, _ = _eb_level(st["r"], st["sku_id"].astype(str) + "|" + st["type"].astype(str))
    st["r"] -= (st["sku_id"].astype(str) + "|" + st["type"].astype(str)).map(e_ts).to_numpy()
    e_dg, _ = _eb_level(st["r"], st["district"].astype(str) + "|" + st["group"].astype(str))
    st["r"] -= (st["district"].astype(str) + "|" + st["group"].astype(str)).map(e_dg).to_numpy()
    # outlet effect shrunk to a type + log-area prior (fitted across outlets) - "outlet scale"
    raw_o = st.groupby("outlet_id")["r"].mean()
    X = pd.get_dummies(o.loc[raw_o.index, "type"]).astype(float)
    X["la"] = np.log1p(area.loc[raw_o.index])
    beta, *_ = np.linalg.lstsq(X.to_numpy(), raw_o.to_numpy(), rcond=None)
    Xa = pd.get_dummies(o["type"]).reindex(columns=X.columns[:-1], fill_value=0).astype(float)
    Xa["la"] = np.log1p(area)
    prior_o = pd.Series(Xa.to_numpy() @ beta, index=o.index)
    e_o, k_o = _eb_level(st["r"], st["outlet_id"], prior_o)
    e_o = e_o.reindex(o.index).fillna(prior_o * 0 + prior_o)        # outlets without stocked pairs: the prior
    st["r"] -= st["outlet_id"].map(e_o).to_numpy()
    e_og, _ = _eb_level(st["r"], st["outlet_id"] + "|" + st["group"].astype(str))

    grid = pd.MultiIndex.from_product([o.index, h.skus["sku_id"]], names=["outlet_id", "sku_id"]).to_frame(index=False)
    grid = grid.merge(h.skus[["sku_id", "group"]], on="sku_id").merge(o[["type", "district"]], left_on="outlet_id", right_index=True)
    grid["eb_sku"] = grid["sku_id"].map(mu)
    grid["eb_type_sku"] = (grid["sku_id"].astype(str) + "|" + grid["type"].astype(str)).map(e_ts).fillna(0.0)
    grid["eb_dist_grp"] = (grid["district"].astype(str) + "|" + grid["group"].astype(str)).map(e_dg).fillna(0.0)
    grid["eb_outlet"] = grid["outlet_id"].map(e_o)
    grid["eb_outlet_grp"] = (grid["outlet_id"] + "|" + grid["group"].astype(str)).map(e_og).fillna(0.0)
    grid["eb_pred"] = grid[["eb_sku", "eb_type_sku", "eb_dist_grp", "eb_outlet", "eb_outlet_grp"]].sum(axis=1)
    return grid[["outlet_id", "sku_id", "eb_pred", "eb_outlet", "eb_outlet_grp", "eb_type_sku", "eb_dist_grp"]]


# ----------------------------------------------------------------------------- order / reorder behaviour
def reorder_features(h: History) -> pd.DataFrame:
    c = h.clean.merge(h.skus[["sku_id", "group", "min_pack"]], on="sku_id")
    end = c["date"].max()
    s = c[~c["is_return"] & (c["units"] > 0)]
    o_months = h.outlets.set_index("outlet_id")["months_active"].replace(0, np.nan)
    od = s[["outlet_id", "date"]].drop_duplicates().sort_values("date")
    od["gap"] = od.groupby("outlet_id")["date"].diff().dt.days
    out_f = pd.DataFrame({
        "rr_visits_per_month": od.groupby("outlet_id").size() / o_months,
        "rr_order_gap_cv": od.groupby("outlet_id")["gap"].std() / od.groupby("outlet_id")["gap"].mean(),
        "rr_active_month_share": s.groupby("outlet_id")["month"].nunique() / o_months,
    })
    # pair-level then aggregated to outlet x group
    ps = s.groupby(["outlet_id", "group", "sku_id"]).agg(n_ord=("date", "nunique"), months=("month", "nunique"),
                                                        first=("date", "min"), units=("units", "sum")).reset_index()
    d2 = s[["outlet_id", "sku_id", "date"]].drop_duplicates().sort_values("date")
    d2["k"] = d2.groupby(["outlet_id", "sku_id"]).cumcount()
    sec = d2[d2["k"] == 1][["outlet_id", "sku_id", "date"]].rename(columns={"date": "second"})
    ps = ps.merge(sec, on=["outlet_id", "sku_id"], how="left")
    ps["ttfr"] = (ps["second"] - ps["first"]).dt.days          # time to first reorder; NaN = never reordered (censored)
    gg = ps.groupby(["outlet_id", "group"])
    g = pd.DataFrame({
        "rr_grp_skus": gg.size(),
        "rr_grp_repeat_rate": gg["n_ord"].apply(lambda x: (x >= 2).mean()),
        "rr_grp_max_months": gg["months"].max(),
        "rr_grp_ttfr_median": gg["ttfr"].median(),
    })
    g["rr_grp_cens_months"] = g["rr_grp_max_months"] / o_months.reindex(g.index.get_level_values(0)).to_numpy()
    sg = s.assign(pk=s["units"] / s["min_pack"])
    gd = sg[["outlet_id", "group", "date"]].drop_duplicates().sort_values("date")
    gd["gap"] = gd.groupby(["outlet_id", "group"])["date"].diff().dt.days
    gq = gd.groupby(["outlet_id", "group"])["gap"]
    g["rr_grp_reorder_median"] = gq.median()
    g["rr_grp_reorder_cv"] = gq.std() / gq.mean()
    g["rr_grp_packs_per_line"] = sg.groupby(["outlet_id", "group"])["pk"].mean()
    g["rr_grp_days_since_last"] = (end - sg.groupby(["outlet_id", "group"])["date"].max()).dt.days
    tot = c.groupby(["outlet_id", "group"]).apply(
        lambda d: -d.loc[d["is_return"], "units"].sum() / max(d.loc[~d["is_return"], "units"].sum(), 1), include_groups=False)
    g["rr_grp_return_ratio"] = tot
    rec = s[s["date"] > end - pd.Timedelta(days=90)].groupby(["outlet_id", "group"])["units"].sum() / 3.0
    hist = s.groupby(["outlet_id", "group"])["units"].sum() / o_months.reindex(
        s.groupby(["outlet_id", "group"])["units"].sum().index.get_level_values(0)).to_numpy()
    g["rr_grp_recent_vs_hist"] = np.log1p(rec.reindex(g.index).fillna(0)) - np.log1p(hist.reindex(g.index))
    g = g.reset_index()

    grid = pd.MultiIndex.from_product([h.outlets["outlet_id"], h.skus["sku_id"]], names=["outlet_id", "sku_id"]).to_frame(index=False)
    grid = grid.merge(h.skus[["sku_id", "group"]], on="sku_id").merge(out_f, left_on="outlet_id", right_index=True, how="left")
    grid = grid.merge(g, on=["outlet_id", "group"], how="left")
    grid["rr_grp_skus"] = grid["rr_grp_skus"].fillna(0)
    return grid.drop(columns=["group"])


# ----------------------------------------------------------------------------- pet-food interest
def pet_features(h: History, sem: pd.DataFrame) -> pd.DataFrame:
    s = h.clean[~h.clean["is_return"] & (h.clean["units"] > 0)]
    o_months = h.outlets.set_index("outlet_id")["months_active"].replace(0, np.nan)
    an = sem.set_index("sku_id")["sem_animal"]
    s = s[s["sku_id"].map(an).fillna(0) > 0]
    u = s.groupby(["outlet_id", "sku_id"])["units"].sum().unstack(fill_value=0.0)
    u = u.reindex(index=h.outlets["outlet_id"], fill_value=0.0)
    rate = u.div(o_months.reindex(u.index), axis=0).fillna(0.0)
    cat_cols = [c for c in rate.columns if an.get(c) == 1]
    dog_cols = [c for c in rate.columns if an.get(c) == 2]
    lr = lambda cols: np.log1p(rate[cols].sum(axis=1)) if cols else pd.Series(0.0, index=rate.index)
    per_o = pd.DataFrame({"cat": lr(cat_cols), "dog": lr(dog_cols), "any": lr(list(rate.columns)),
                          "n": (u > 0).sum(axis=1)})
    grid = pd.MultiIndex.from_product([h.outlets["outlet_id"], h.skus["sku_id"]], names=["outlet_id", "sku_id"]).to_frame(index=False)
    grid["animal"] = grid["sku_id"].map(an).fillna(0).to_numpy()
    pj = per_o.reindex(grid["outlet_id"]).reset_index(drop=True)
    pet = grid["animal"] > 0
    grid["pet_any_lq"] = np.where(pet, pj["any"], np.nan)
    grid["pet_n_skus"] = np.where(pet, pj["n"], np.nan)
    grid["pet_same_animal_lq"] = np.where(grid["animal"] == 1, pj["cat"], np.where(grid["animal"] == 2, pj["dog"], np.nan))
    grid["pet_other_animal_lq"] = np.where(grid["animal"] == 1, pj["dog"], np.where(grid["animal"] == 2, pj["cat"], np.nan))
    return grid.drop(columns=["animal"])


EB = ["eb_pred", "eb_outlet", "eb_outlet_grp", "eb_type_sku", "eb_dist_grp"]
RR = ["rr_visits_per_month", "rr_order_gap_cv", "rr_active_month_share", "rr_grp_skus", "rr_grp_repeat_rate", "rr_grp_max_months",
      "rr_grp_ttfr_median", "rr_grp_cens_months", "rr_grp_reorder_median", "rr_grp_reorder_cv", "rr_grp_packs_per_line",
      "rr_grp_days_since_last", "rr_grp_return_ratio", "rr_grp_recent_vs_hist"]
PET = ["pet_any_lq", "pet_n_skus", "pet_same_animal_lq", "pet_other_animal_lq"]
SEM = ["sem_size_kg_l", "sem_price_per_kg_l", "sem_pack_cost", "sem_rel_price", "sem_rel_size", "sem_animal", "sem_form", "sem_premium"]


def all_v14(h: History) -> pd.DataFrame:
    sem = sku_semantics(h.skus)
    f = eb_features(h).merge(reorder_features(h), on=["outlet_id", "sku_id"]).merge(pet_features(h, sem), on=["outlet_id", "sku_id"])
    return f.merge(sem, on="sku_id")
