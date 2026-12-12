"""Reproducible cleaning of shipment document lines.

Decisions (all documented in the data-quality report):

1. Exact duplicate document lines (same doc_id, date, outlet, sku, type,
   units, amount) are removed: a document line cannot legitimately repeat.
2. Quantity errors. ``amount_kzt`` is consistent with the list price minus a
   small discount (0.90-1.00 of list price) on >99% of rows, while ``units``
   sometimes carries a typo: an extra digit (x10 +d), a lost digit (/10) or 0.
   For rows whose implied price ratio is implausible we restore units from the
   amount: ``units = amount / (price * outlet_discount)``, snapped to the
   nearest multiple of the SKU minimum pack. Amount is kept as is.
3. Returns (``doc_type == 'возврат'``) are kept as negative units: they are
   real flows. Net units per pair are clipped at zero when aggregated.
4. Large volumes are NOT removed: after fixing typos the remaining extreme
   lines belong to key accounts / supermarkets with consistently high volume.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd

RATIO_LO, RATIO_HI = 0.80, 1.02
SHIP, RET = "отгрузка", "возврат"


@dataclass
class CleaningReport:
    raw_rows: int = 0
    exact_duplicates: int = 0
    returns_rows: int = 0
    returns_units: float = 0.0
    zero_unit_rows: int = 0
    quantity_errors_fixed: int = 0
    quantity_errors_x10: int = 0
    quantity_errors_div10: int = 0
    quantity_error_units_before: float = 0.0
    quantity_error_units_after: float = 0.0
    non_pack_multiple_rows_after: int = 0
    clean_rows: int = 0
    units_raw_total: float = 0.0
    units_clean_total: float = 0.0
    amount_total: float = 0.0
    examples: list = field(default_factory=list)

    def to_dict(self) -> dict:
        return {k: (float(v) if isinstance(v, (np.floating,)) else v) for k, v in self.__dict__.items()}


def clean_shipments(ship: pd.DataFrame, skus: pd.DataFrame) -> tuple[pd.DataFrame, CleaningReport]:
    rep = CleaningReport()
    rep.raw_rows = int(len(ship))
    rep.units_raw_total = float(ship["units"].sum())

    key = ["doc_id", "date", "outlet_id", "sku_id", "doc_type", "units", "amount_kzt"]
    dup = ship.duplicated(key)
    rep.exact_duplicates = int(dup.sum())
    df = ship.loc[~dup].copy()

    df = df.merge(skus[["sku_id", "price_kzt", "min_pack"]], on="sku_id", how="left")
    df["units_raw"] = df["units"].astype(float)
    is_ret = df["doc_type"].eq(RET)
    rep.returns_rows = int(is_ret.sum())

    with np.errstate(divide="ignore", invalid="ignore"):
        ratio = df["amount_kzt"].abs() / (df["units"].abs() * df["price_kzt"])
    ok = ratio.between(RATIO_LO, RATIO_HI) & df["units"].ne(0)

    # outlet-level discount estimated on clean shipment rows only
    disc = ratio[ok & ~is_ret].groupby(df.loc[ok & ~is_ret, "outlet_id"]).median()
    global_disc = float(ratio[ok & ~is_ret].median())
    d = df["outlet_id"].map(disc).fillna(global_disc)

    bad = ~ok & df["amount_kzt"].abs().gt(0)
    rep.zero_unit_rows = int((df["units"].eq(0)).sum())
    est = df.loc[bad, "amount_kzt"].abs() / (df.loc[bad, "price_kzt"] * d[bad])
    mp = df.loc[bad, "min_pack"].astype(float)
    snapped = np.where(est >= 0.5 * mp, np.round(est / mp) * mp, np.round(est))
    snapped = np.maximum(snapped, 1)
    sign = np.where(is_ret[bad], -1.0, 1.0)
    r_bad = ratio[bad]
    rep.quantity_errors_x10 = int((r_bad < 0.2).sum())
    rep.quantity_errors_div10 = int((r_bad > 2).sum())
    rep.quantity_error_units_before = float(df.loc[bad, "units"].sum())
    df.loc[bad, "units"] = snapped * sign
    rep.quantity_error_units_after = float(df.loc[bad, "units"].sum())
    rep.quantity_errors_fixed = int(bad.sum())
    df["units_fixed"] = bad
    rep.returns_units = float(df.loc[is_ret, "units"].sum())
    rep.non_pack_multiple_rows_after = int((df["units"] % df["min_pack"] != 0).sum())
    ex = df.loc[bad].head(8)
    rep.examples = [
        {"doc_id": r.doc_id, "sku_id": r.sku_id, "units_raw": float(r.units_raw), "units_fixed": float(r.units),
         "amount_kzt": float(r.amount_kzt), "price_kzt": float(r.price_kzt)}
        for r in ex.itertuples()
    ]

    df["date"] = pd.to_datetime(df["date"])
    df["month"] = df["date"].dt.strftime("%Y-%m")
    df["is_return"] = is_ret.to_numpy()
    df = df.drop(columns=["price_kzt", "min_pack"])
    rep.clean_rows = int(len(df))
    rep.units_clean_total = float(df["units"].sum())
    rep.amount_total = float(df["amount_kzt"].sum())
    return df.reset_index(drop=True), rep
