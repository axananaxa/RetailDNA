"""History context: everything we know about outlets, SKUs and pairs from
shipment history up to a cutoff month. All model features are derived from
this object, so a cutoff (e.g. dropping the last month) gives a leakage-safe
"past" view for stability checks and backtests.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd


def month_index(ts: pd.Series) -> pd.Series:
    return ts.dt.year * 12 + ts.dt.month


@dataclass
class History:
    cutoff_month: str
    end_date: pd.Timestamp
    months: list[str]
    clean: pd.DataFrame          # clean lines up to cutoff
    pairs: pd.DataFrame          # stocked pair stats (any shipment)
    monthly_pair: pd.DataFrame   # outlet, sku, month, units, amount
    outlets: pd.DataFrame        # outlet table enriched with profile
    skus: pd.DataFrame
    intro: pd.DataFrame          # in-history introductions with month 2-3 rates


def _pair_stats(clean: pd.DataFrame, end_date: pd.Timestamp, outlets: pd.DataFrame) -> pd.DataFrame:
    sales = clean[~clean["is_return"]]
    g = sales.groupby(["outlet_id", "sku_id"])
    st = pd.DataFrame({
        "first": g["date"].min(),
        "last": g["date"].max(),
        "n_ship": g.size(),
        "n_months": g["month"].nunique(),
    })
    net = clean.groupby(["outlet_id", "sku_id"]).agg(units=("units", "sum"), amount=("amount_kzt", "sum"))
    st = st.join(net, how="left")
    st["units"] = st["units"].clip(lower=0)
    st["amount"] = st["amount"].clip(lower=0)
    st = st.reset_index()
    end_mi = end_date.year * 12 + end_date.month
    st["months_active"] = (end_mi - month_index(st["first"]) + 1).clip(lower=1)
    # steady-state rate: units per month since first shipment
    st["q"] = st["units"] / st["months_active"]
    st["lq"] = np.log1p(st["q"])
    st["days_since_last"] = (end_date - st["last"]).dt.days
    # order rhythm: median days between shipments of the pair
    s2 = sales[["outlet_id", "sku_id", "date"]].drop_duplicates().sort_values("date")
    s2["gap"] = s2.groupby(["outlet_id", "sku_id"])["date"].diff().dt.days
    gi = s2.groupby(["outlet_id", "sku_id"])["gap"].agg(["median", "max", "std", "mean"]).rename(
        columns={"median": "gap_median", "max": "gap_max", "std": "gap_std", "mean": "gap_mean"})
    st = st.merge(gi.reset_index(), on=["outlet_id", "sku_id"], how="left")
    st["gap_cv"] = st["gap_std"] / st["gap_mean"]
    return st


def _intro_pairs(monthly_pair: pd.DataFrame, pairs: pd.DataFrame, outlets: pd.DataFrame,
                 end_mi: int) -> pd.DataFrame:
    """Pairs first shipped during the history window at established outlets.

    For each such pair we measure the average shipments in months 2-3 after the
    first delivery (k=1,2), exactly like the official target definition. These
    are the closest historical analogue of a "new placement" — but they are
    still chosen by reps, i.e. selection-biased.
    """
    est = set(outlets.loc[outlets["opened_at"].isna(), "outlet_id"])
    p = pairs[["outlet_id", "sku_id", "first"]].copy()
    p["fmi"] = month_index(p["first"])
    start_mi = 2025 * 12 + 12
    p = p[(p["fmi"] > start_mi) & (p["fmi"] <= end_mi - 2) & p["outlet_id"].isin(est)]
    m = monthly_pair.merge(p[["outlet_id", "sku_id", "fmi"]], on=["outlet_id", "sku_id"])
    m["k"] = m["mi"] - m["fmi"]
    m = m[m["k"].isin([1, 2])]
    y = m.groupby(["outlet_id", "sku_id"])["units"].sum() / 2.0
    p = p.set_index(["outlet_id", "sku_id"])
    p["y23"] = y.reindex(p.index).fillna(0.0).clip(lower=0)
    return p.reset_index()


def build_history(clean_all: pd.DataFrame, outlets: pd.DataFrame, skus: pd.DataFrame,
                  cutoff_month: str = "2026-11") -> History:
    clean = clean_all[clean_all["month"] <= cutoff_month].copy()
    end_date = clean["date"].max()
    months = sorted(clean["month"].unique())
    end_mi = int(cutoff_month[:4]) * 12 + int(cutoff_month[5:])

    mp = clean.groupby(["outlet_id", "sku_id", "month"]).agg(
        units=("units", "sum"), amount=("amount_kzt", "sum")).reset_index()
    mp["mi"] = mp["month"].str[:4].astype(int) * 12 + mp["month"].str[5:].astype(int)

    pairs = _pair_stats(clean, end_date, outlets)
    pairs = pairs.merge(skus[["sku_id", "group", "price_kzt", "weight_kg", "min_pack"]], on="sku_id")

    # ---- outlet profile ---------------------------------------------------
    o = outlets.copy()
    o["is_new"] = o["opened_at"].notna()
    first_any = clean.groupby("outlet_id")["date"].min()
    o["first_shipment"] = o["outlet_id"].map(first_any)
    o["months_active"] = (end_mi - month_index(o["first_shipment"]) + 1).clip(lower=1)
    o.loc[o["first_shipment"].isna(), "months_active"] = 0
    tot = clean.groupby("outlet_id").agg(units_total=("units", "sum"), amount_total=("amount_kzt", "sum"))
    kg = clean.merge(skus[["sku_id", "weight_kg"]], on="sku_id")
    kg = (kg["units"] * kg["weight_kg"]).groupby(kg["outlet_id"]).sum()
    o = o.merge(tot, left_on="outlet_id", right_index=True, how="left")
    o["kg_total"] = o["outlet_id"].map(kg)
    for c in ["units_total", "amount_total", "kg_total"]:
        o[c] = o[c].fillna(0.0)
    act = o["months_active"].replace(0, np.nan)
    o["units_month"] = (o["units_total"] / act).fillna(0.0)
    o["amount_month"] = (o["amount_total"] / act).fillna(0.0)
    o["kg_month"] = (o["kg_total"] / act).fillna(0.0)
    o["n_skus"] = o["outlet_id"].map(pairs[pairs["n_ship"] >= 1].groupby("outlet_id").size()).fillna(0).astype(int)
    # discount level
    d = clean.merge(skus[["sku_id", "price_kzt"]], on="sku_id")
    d = d[~d["is_return"] & (d["units"] > 0)]
    disc = (d["amount_kzt"].groupby(d["outlet_id"]).sum() /
            (d["units"] * d["price_kzt"]).groupby(d["outlet_id"]).sum())
    o["price_ratio"] = o["outlet_id"].map(disc)
    # order rhythm (distinct delivery dates)
    dd = clean[~clean["is_return"]][["outlet_id", "date"]].drop_duplicates().sort_values("date")
    dd["gap"] = dd.groupby("outlet_id")["date"].diff().dt.days
    o["order_interval_days"] = o["outlet_id"].map(dd.groupby("outlet_id")["gap"].median())
    o["n_deliveries"] = o["outlet_id"].map(dd.groupby("outlet_id").size()).fillna(0)
    # group shares
    ga = clean.merge(skus[["sku_id", "group"]], on="sku_id").groupby(["outlet_id", "group"])["amount_kzt"].sum().unstack(fill_value=0)
    gshare = ga.div(ga.sum(axis=1).replace(0, np.nan), axis=0).fillna(0)
    gshare.columns = [f"gshare_{c}" for c in gshare.columns]
    o = o.merge(gshare, left_on="outlet_id", right_index=True, how="left")
    for c in gshare.columns:
        o[c] = o[c].fillna(0.0)

    intro = _intro_pairs(mp, pairs, o, end_mi)
    intro = intro.merge(o[["outlet_id", "type"]], on="outlet_id").merge(skus[["sku_id", "group", "min_pack"]], on="sku_id")
    return History(cutoff_month=cutoff_month, end_date=end_date, months=months, clean=clean,
                   pairs=pairs, monthly_pair=mp, outlets=o, skus=skus.copy(), intro=intro)
