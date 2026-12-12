from __future__ import annotations

import numpy as np

from backend.app.services.builders import product_row, recommendation
from backend.app.services.store import Store, records


def list_products(s: Store) -> list[dict]:
    return [product_row(r) for r in s.products.to_dict("records")]


def categories(s: Store, sku_id: str) -> list[dict]:
    d = s.cat_meta[s.cat_meta["sku_id"] == sku_id]
    return [{"code": r["code"], "label": r["label"], "description": r["description"], "n_outlets": int(r["n_outlets"]),
             "median_potential": float(r["median_potential"]), "p25": float(r["p25"]), "p75": float(r["p75"]),
             "share_stocked": float(r["share_stocked"]), "top_type": r["top_type"],
             "example_outlet": r["example_outlet"]} for r in d.to_dict("records")]


def product_detail(s: Store, sku_id: str) -> dict | None:
    if sku_id not in s.prod_idx.index:
        return None
    prod = product_row(s.prod_idx.loc[sku_id].to_dict())
    ms = s.monthly_sku[s.monthly_sku["sku_id"] == sku_id].set_index("month")
    monthly = [{"month": m, "units": float(ms["units"].get(m, 0)), "amount_kzt": float(ms["amount_kzt"].get(m, 0)),
                "n_outlets": int(ms["n_outlets"].get(m, 0))} for m in s.months]
    p = s.pairs[s.pairs["sku_id"] == sku_id]
    by_type = []
    for t, d in p.groupby("type"):
        st = d[d["stocked"] & (d["n_ship"] >= 2)]
        new = d[d["eligible"]]
        by_type.append({"type": t, "n_outlets": int(len(d)), "coverage": float(d["stocked"].mean()),
                        "median_units": float(st["q_hist"].median()) if len(st) else 0.0,
                        "forecast_median_new": float(new["pred_units"].median()) if len(new) else 0.0})
    by_type.sort(key=lambda x: -x["median_units"])
    rel = s.related[s.related["sku_id"] == sku_id].sort_values("lift", ascending=False).head(6)
    names = s.skus.set_index("sku_id")["name"]
    related = [{"sku_id": r.other_id, "name": names[r.other_id], "lift": round(float(r.lift), 2),
                "co_share": round(float(r.co_share), 3)} for r in rel.itertuples()]
    top = p[p["eligible"] & (p["ev_kzt"] > 0)].sort_values("ev_kzt", ascending=False).head(20)
    q = s.sku_quality.get(sku_id, {})
    st = p[p["stocked"] & (p["n_ship"] >= 2)]
    new = p[p["eligible"]]
    sb = {"stocked_median": float(st["q_hist"].median()) if len(st) else 0.0,
          "new_median_forecast": float(new["pred_units"].median()) if len(new) else 0.0}
    sb["ratio"] = round(sb["stocked_median"] / sb["new_median_forecast"], 2) if sb["new_median_forecast"] > 0 else None
    return {"product": prod, "monthly": monthly, "by_type": by_type, "categories": categories(s, sku_id),
            "related": related, "top_new_outlets": [recommendation(r, i + 1) for i, r in enumerate(top.to_dict("records"))],
            "forecast_quality": {"n": q.get("n", 0), "logmae": q.get("logmae"), "wape": q.get("wape"),
                                 "bias": q.get("bias"), "baseline_logmae": q.get("baseline_logmae")},
            "selection_bias": sb}


def segments(s: Store, sku_id: str) -> dict | None:
    if sku_id not in s.prod_idx.index:
        return None
    p = s.pairs[s.pairs["sku_id"] == sku_id]
    dist = []
    for code, d in p.groupby("category"):
        dist.append({"code": code, "n": int(len(d)), "min": float(d["potential"].min()),
                     "median": float(d["potential"].median()), "max": float(d["potential"].max())})
    seg = s.report.get("segmentation", {})
    return {"sku_id": sku_id, "name": s.prod_idx.loc[sku_id, "name"], "categories": categories(s, sku_id),
            "k_comparison": seg.get("k_comparison", []), "distribution": dist}
