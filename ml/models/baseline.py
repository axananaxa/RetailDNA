"""Faithful re-implementation of the organizer baseline from starter.ipynb.

Kept intentionally identical (its own minimal cleaning, type categories,
stocked medians) so that comparisons against it are honest.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from ml import config


class OfficialBaseline:
    def __init__(self, ship_raw: pd.DataFrame, outlets: pd.DataFrame, skus: pd.DataFrame):
        ship = ship_raw.drop_duplicates(["doc_id", "sku_id", "units", "doc_type"])
        sales = ship[(ship["doc_type"] == "отгрузка") & (ship["units"] > 0)]
        g = sales.groupby(["outlet_id", "sku_id"])
        st = pd.DataFrame({"first": g["date"].min(), "last": g["date"].max(), "n_ship": g.size()})
        st["units"] = ship.groupby(["outlet_id", "sku_id"])["units"].sum().reindex(st.index).clip(lower=0)
        first = pd.to_datetime(st["first"])
        he = config.HIST_END
        months = (he.year - first.dt.year) * 12 + (he.month - first.dt.month) + 1
        st["q"] = st["units"] / months.clip(lower=1)
        st = st.reset_index()
        self.st = st
        stocked = st[st["n_ship"] >= 2]
        cat_of = dict(zip(outlets["outlet_id"], np.where(outlets["is_key_account"] == 1, "KA", outlets["type"])))
        all_pairs = pd.MultiIndex.from_product([outlets["outlet_id"], skus["sku_id"]],
                                               names=["outlet_id", "sku_id"]).to_frame(index=False)
        all_pairs["category"] = all_pairs["outlet_id"].map(cat_of)
        self.all_pairs = all_pairs
        self.rate = (stocked.merge(all_pairs, on=["outlet_id", "sku_id"])
                     .groupby(["sku_id", "category"])["q"].median().rename("rate").reset_index())
        self.sku_median = stocked.groupby("sku_id")["q"].median().rename("sku_median").reset_index()

    def predict(self, pairs: pd.DataFrame) -> np.ndarray:
        f = (pairs[["outlet_id", "sku_id"]].merge(self.all_pairs, on=["outlet_id", "sku_id"], how="left")
             .merge(self.rate, on=["sku_id", "category"], how="left")
             .merge(self.sku_median, on="sku_id", how="left"))
        return f["rate"].fillna(f["sku_median"]).fillna(0).to_numpy()
