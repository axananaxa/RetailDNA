"""Convert artifact rows into API objects (see docs/API_CONTRACT.md)."""
from __future__ import annotations

import pandas as pd

from backend.app.services.store import clean
from ml.recommendations.explain import drivers, reason_new


def recommendation(r, rank: int | None = None) -> dict:
    r = dict(r)
    units = round(float(r["pred_units"]), 2)
    price = float(r["price_kzt"])
    d = drivers(r, top=4)
    reason = r.get("reason") if isinstance(r.get("reason"), str) and r.get("reason") else reason_new(r)
    return {
        "rank": int(rank if rank is not None else (r.get("rank") or 0) or 0),
        "rep_id": r["rep_id"], "rep_name": r.get("rep_name"),
        "outlet_id": r["outlet_id"], "outlet_type": r["type"], "district": r.get("district"),
        "locality": r.get("locality"), "is_new_outlet": bool(r.get("is_new")),
        "sku_id": r["sku_id"], "sku_name": r["sku_name"], "group": r["group"],
        "units": round(units, 2), "amount_kzt": round(units * price), "kg": round(units * float(r["weight_kg"]), 2),
        "price_kzt": price, "min_pack": int(r["min_pack"]),
        "packs_2m": round(2 * units / float(r["min_pack"]), 2),
        "p_pack": clean(round(float(r["p_pack"]), 3)),
        "expected_value_kzt": round(float(r["ev_kzt"])),
        "risk": r["risk"], "category": r["category"], "category_label": r.get("category_label"),
        "reason": reason,
        "drivers": [x["text"] for x in d],
    }


def plan_row(r) -> dict:
    return {
        "rep_id": r["rep_id"], "outlet_id": r["outlet_id"], "outlet_type": r.get("outlet_type"),
        "sku_id": r["sku_id"], "sku_name": r.get("sku_name"), "group": r.get("group"),
        "action": r["action"], "units": clean(r["units"]), "amount_kzt": clean(r["amount_kzt"]), "kg": clean(r["kg"]),
        "reason": r.get("reason") or "", "risk": clean(r.get("risk")) if isinstance(r.get("risk"), str) else None,
        "last_shipment": clean(r.get("last_shipment")) if isinstance(r.get("last_shipment"), str) else None,
        "n_shipments": int(r["n_shipments"]) if r.get("n_shipments") is not None and not pd.isna(r.get("n_shipments")) else None,
    }


OUTLET_FIELDS = ["outlet_id", "type", "district", "locality", "area_m2", "checkouts", "is_key_account", "opened_at",
                 "is_new", "rep_id", "rep_name", "supervisor_id", "n_skus", "units_month", "amount_month", "kg_month",
                 "top_group", "potential_amount", "n_opportunities", "n_dns"]


def outlet_row(r, extended: bool = False) -> dict:
    out = {k: clean(r.get(k)) for k in OUTLET_FIELDS}
    out["is_key_account"] = bool(out["is_key_account"])
    out["is_new"] = bool(out["is_new"])
    for k in ("units_month", "amount_month", "kg_month", "potential_amount"):
        out[k] = round(out[k] or 0.0, 2)
    if extended:
        out["months_active"] = clean(r.get("months_active"))
        out["first_shipment"] = clean(r.get("first_shipment"))
        out["order_interval_days"] = clean(r.get("order_interval_days"))
    return out


PRODUCT_FIELDS = ["sku_id", "name", "group", "price_kzt", "weight_kg", "min_pack", "n_outlets", "coverage",
                  "units_month", "amount_month", "avg_units_per_outlet", "potential_outlets", "potential_amount",
                  "n_dns", "val_n", "val_logmae", "trend"]


def product_row(r) -> dict:
    out = {k: clean(r.get(k)) if k != "trend" else list(r.get(k)) for k in PRODUCT_FIELDS}
    return out
