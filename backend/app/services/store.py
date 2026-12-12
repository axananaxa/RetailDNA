"""In-memory store of precomputed artifacts (produced by run_pipeline.py).

Loaded once at startup; the API never retrains models. Swap the artifacts
folder and restart to deploy a new model.
"""
from __future__ import annotations

import json
import math
from functools import cached_property
from pathlib import Path

import numpy as np
import pandas as pd

from backend.app.core import config


def clean(v):
    """Make a value JSON-safe (NaN -> None, numpy -> python)."""
    if v is None:
        return None
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating, float)):
        f = float(v)
        return None if math.isnan(f) or math.isinf(f) else f
    if isinstance(v, (np.bool_,)):
        return bool(v)
    if isinstance(v, pd.Timestamp):
        return v.strftime("%Y-%m-%d")
    return v


def records(df: pd.DataFrame) -> list[dict]:
    return [{k: clean(v) for k, v in r.items()} for r in df.to_dict("records")]


class Store:
    def __init__(self, path: Path):
        self.path = Path(path)
        if not (self.path / "pairs.parquet").exists():
            raise FileNotFoundError(
                f"Артефакты не найдены в {self.path}. Запустите: python run_pipeline.py")
        rd = lambda n: pd.read_parquet(self.path / f"{n}.parquet")  # noqa: E731
        self.meta = json.loads((self.path / "meta.json").read_text(encoding="utf-8"))
        self.report = json.loads((self.path / "model_report.json").read_text(encoding="utf-8"))
        self.skus = rd("skus")
        self.reps = rd("reps")
        self.outlets = rd("outlets")
        self.pairs = rd("pairs")
        self.pairs_hist = rd("pairs_history")
        self.plan = rd("plan")
        self.cat_meta = rd("categories_meta")
        self.similar = rd("similar_outlets")
        self.related = rd("related_products")
        self.monthly_outlet = rd("monthly_outlet")
        self.monthly_outlet_group = rd("monthly_outlet_group")
        self.monthly_sku = rd("monthly_sku")
        self.monthly_total = rd("monthly_total")
        self.monthly_group = rd("monthly_group")
        self.months = sorted(self.monthly_total["month"].unique().tolist())
        self._prepare()

    # ------------------------------------------------------------------
    def _prepare(self) -> None:
        sk = self.skus.set_index("sku_id")
        o = self.outlets
        o["is_key_account"] = o["is_key_account"].astype(bool)
        o["is_new"] = o["is_new"].astype(bool)
        self.o_idx = o.set_index("outlet_id", drop=False)
        cat_label = {(r.sku_id, r.code): r.label for r in self.cat_meta.itertuples()}

        p = self.pairs
        p["sku_name"] = p["sku_id"].map(sk["name"])
        p["category_label"] = [cat_label.get((s, c), c) for s, c in zip(p["sku_id"], p["category"])]
        oi = self.o_idx
        p["district"] = p["outlet_id"].map(oi["district"])
        p["locality"] = p["outlet_id"].map(oi["locality"])
        p["opened_at"] = p["outlet_id"].map(oi["opened_at"])
        p["rep_name"] = p["outlet_id"].map(oi["rep_name"])
        p["supervisor_id"] = p["outlet_id"].map(oi["supervisor_id"])
        p["is_key_account"] = p["outlet_id"].map(oi["is_key_account"])
        self.p_idx = p.set_index(["outlet_id", "sku_id"], drop=False).sort_index()

        ph = self.pairs_hist
        self.ph_idx = ph.set_index(["outlet_id", "sku_id"]).sort_index()

        pl = self.plan
        pl["outlet_type"] = pl["outlet_id"].map(oi["type"])
        pl["sku_name"] = pl["sku_id"].map(sk["name"])
        pl["group"] = pl["sku_id"].map(sk["group"])
        pl["supervisor_id"] = pl["rep_id"].map(self.reps.set_index("rep_id")["supervisor_id"])
        hist = ph.set_index(["outlet_id", "sku_id"])
        keys = list(zip(pl["outlet_id"], pl["sku_id"]))
        pl["last_shipment"] = [hist["last"].get(k) if k in hist.index else None for k in keys]
        pl["n_shipments"] = [hist["n_ship"].get(k) if k in hist.index else None for k in keys]

        # product table
        ms = self.monthly_sku
        stocked = ph[ph["n_ship"] >= 1]
        n_months = len(self.months)
        prod = self.skus.copy()
        prod["n_outlets"] = prod["sku_id"].map(stocked.groupby("sku_id").size()).fillna(0).astype(int)
        prod["coverage"] = prod["n_outlets"] / len(o)
        tot = ms.groupby("sku_id")[["units", "amount_kzt"]].sum()
        prod["units_month"] = prod["sku_id"].map(tot["units"]) / n_months
        prod["amount_month"] = prod["sku_id"].map(tot["amount_kzt"]) / n_months
        prod["avg_units_per_outlet"] = prod["sku_id"].map(stocked[stocked["n_ship"] >= 2].groupby("sku_id")["q"].median())
        elig = p[p["eligible"] & (p["risk"] != "high")]
        prod["potential_outlets"] = prod["sku_id"].map(elig.groupby("sku_id").size()).fillna(0).astype(int)
        good = p[p["eligible"] & (p["ev_kzt"] > 0) & (p["p_pack"] >= 0.5)]
        prod["potential_amount"] = prod["sku_id"].map((good["pred_units"] * good["price_kzt"]).groupby(good["sku_id"]).sum()).fillna(0)
        prod["n_dns"] = prod["sku_id"].map(pl[pl["action"] == "do_not_sell"].groupby("sku_id").size()).fillna(0).astype(int)
        # out-of-fold validation quality per SKU (computed by the pipeline)
        oof = {r["sku_id"]: r for r in self.report.get("by_sku", [])}
        self.sku_quality = oof
        prod["val_n"] = prod["sku_id"].map(lambda s: oof.get(s, {}).get("n", 0)).astype(int)
        prod["val_logmae"] = prod["sku_id"].map(lambda s: oof.get(s, {}).get("logmae"))
        trend = ms.pivot_table(index="sku_id", columns="month", values="units", fill_value=0).reindex(columns=self.months, fill_value=0)
        prod["trend"] = prod["sku_id"].map(lambda s: [float(x) for x in trend.loc[s].tolist()] if s in trend.index else [0.0] * n_months)
        self.products = prod
        self.prod_idx = prod.set_index("sku_id", drop=False)

    # ------------------------------------------------------------------
    @cached_property
    def outlet_rows(self) -> pd.DataFrame:
        cols = ["outlet_id", "type", "district", "locality", "area_m2", "checkouts", "is_key_account", "opened_at",
                "is_new", "rep_id", "rep_name", "supervisor_id", "n_skus", "units_month", "amount_month", "kg_month",
                "top_group", "potential_amount", "n_opportunities", "n_dns", "months_active", "first_shipment",
                "order_interval_days"]
        return self.outlets[cols].copy()


_store: Store | None = None


def get_store() -> Store:
    global _store
    if _store is None:
        _store = Store(config.ARTIFACTS)
    return _store


def reload_store() -> Store:
    global _store
    _store = Store(config.ARTIFACTS)
    return _store
