"""Forecast lab and what-if simulator. Uses precomputed model outputs only."""
from __future__ import annotations

import numpy as np

from backend.app.services.builders import outlet_row, product_row
from backend.app.services.store import Store, clean
from ml.recommendations.explain import drivers, p_text, summary_text

DISCLAIMER = ("Валовая оценка отгрузок новых товаров в точку, а не гарантированный прирост выручки точки. "
              "Возможное замещение других товаров (каннибализация) в данных не измеряется.")


def _risk_reasons(r) -> list[str]:
    out = []
    p = float(r["p_pack"])
    if p < 0.45:
        out.append(f"Высок риск, что партия {int(r['min_pack'])} шт не уйдёт за 2 месяца (уходит в {p_text(p)} сценариев)")
    elif p < 0.7:
        out.append(f"Средний риск: партия {int(r['min_pack'])} шт уходит за 2 месяца в {p_text(p)} сценариев")
    else:
        out.append(f"Партия {int(r['min_pack'])} шт уходит за 2 месяца в {p_text(p)} сценариев ошибки модели — оценка, не гарантия")
    if bool(r.get("is_new")):
        out.append("Точка открылась недавно — короткая история, неопределённость выше")
    if int(r.get("n_group_stocked") or 0) == 0:
        out.append("Точка не берёт ни одного товара этой группы — нет прямого сигнала спроса")
    if r["pred_high"] > 3 * max(r["pred_low"], 0.5):
        out.append(f"Широкий диапазон прогноза: {r['pred_low']:.1f}–{r['pred_high']:.1f} шт/мес")
    return out


def forecast(s: Store, outlet_id: str, sku_id: str) -> dict | None:
    key = (outlet_id, sku_id)
    if key not in s.p_idx.index:
        return None
    r = s.p_idx.loc[key]
    if hasattr(r, "iloc") and getattr(r, "ndim", 1) == 2:
        r = r.iloc[0]
    r = r.to_dict()
    o = s.o_idx.loc[outlet_id].to_dict()
    plan_new = s.plan[(s.plan["outlet_id"] == outlet_id) & (s.plan["sku_id"] == sku_id)]
    if r["stocked"]:
        status = "stocked"
    elif r["is_val"]:
        status = "validation"
    elif len(plan_new) and (plan_new["action"] == "new").any():
        status = "recommended"
    else:
        status = "eligible" if r["eligible"] else "other"
    current = None
    if r["stocked"] and key in s.ph_idx.index:
        h = s.ph_idx.loc[key]
        current = {"units": round(float(h["q"]), 2), "amount_kzt": round(float(h["q"]) * float(r["price_kzt"])),
                   "n_shipments": int(h["n_ship"]), "last_shipment": clean(h["last"])}
    units = round(float(r["pred_units"]), 2)
    pred = {"units": round(units, 2), "amount_kzt": round(units * float(r["price_kzt"])),
            "kg": round(units * float(r["weight_kg"]), 2), "low": round(float(r["pred_low"]), 2),
            "high": round(float(r["pred_high"]), 2), "packs_2m": round(2 * units / float(r["min_pack"]), 2),
            "min_pack": int(r["min_pack"]), "p_pack": round(float(r["p_pack"]), 3), "risk": r["risk"],
            "expected_value_kzt": round(float(r["ev_kzt"])),
            "risk_reasons": _risk_reasons(r), "kind": "forecast"}
    dr = drivers(r, top=6)
    expl = {"summary": summary_text(r),
            "drivers": [{"label": d["label"], "value": d["value"], "effect": d["effect"], "text": d["text"]} for d in dr]}
    # evidence: similar outlets that stock this SKU
    sim = s.similar[s.similar["outlet_id"] == outlet_id].sort_values("rank")
    ev_sim = []
    for x in sim.itertuples():
        k2 = (x.neighbor_id, sku_id)
        if k2 in s.ph_idx.index:
            hh = s.ph_idx.loc[k2]
            ev_sim.append({"outlet_id": x.neighbor_id, "type": s.o_idx.loc[x.neighbor_id, "type"],
                           "units": round(float(hh["q"]), 2), "similarity": round(float(x.similarity), 3)})
    cat = s.cat_meta[(s.cat_meta["sku_id"] == sku_id) & (s.cat_meta["code"] == r["category"])]
    evidence = {
        "category": r["category"], "category_label": r["category_label"],
        "category_median": float(cat["median_potential"].iloc[0]) if len(cat) else None,
        "same_type_median": clean(np.expm1(r["skut_lq"])) if r.get("skut_lq") is not None else None,
        "stocked_peers_median": clean(np.expm1(r["knn_lq"])) if r.get("knn_lq") is not None else None,
        "similar_outlets": ev_sim[:8],
    }
    mo = s.monthly_outlet[s.monthly_outlet["outlet_id"] == outlet_id].set_index("month")["units"]
    mg = s.monthly_outlet_group[(s.monthly_outlet_group["outlet_id"] == outlet_id) &
                                (s.monthly_outlet_group["group"] == r["group"])].set_index("month")["units"]
    history = [{"month": m, "outlet_units": float(mo.get(m, 0.0)), "group_units": float(mg.get(m, 0.0))} for m in s.months]
    from backend.app.services.builders import outlet_row as _orow
    return {"outlet": _orow(o), "product": product_row(s.prod_idx.loc[sku_id].to_dict()), "status": status,
            "current": current, "prediction": pred, "explanation": expl, "evidence": evidence, "history": history,
            "validation_actual": clean(r["val_actual"]) if r["is_val"] else None}


def simulate(s: Store, outlet_id: str, sku_ids: list[str]) -> dict | None:
    if outlet_id not in s.o_idx.index:
        return None
    o = s.o_idx.loc[outlet_id].to_dict()
    items = []
    tot = {"units": 0.0, "amount_kzt": 0.0, "kg": 0.0, "expected_value_kzt": 0.0, "high_risk": 0, "min_pack_cost_kzt": 0.0}
    for sku in dict.fromkeys(sku_ids):
        key = (outlet_id, sku)
        if key not in s.p_idx.index:
            continue
        r = s.p_idx.loc[key].to_dict()
        units = round(float(r["pred_units"]), 2)
        price = float(r["price_kzt"])
        if r["stocked"]:
            note, eligible = "Товар уже отгружался в эту точку — это не новая постановка", False
        elif r["is_val"]:
            note, eligible = "Проверочная пара: по правилам кейса не засчитывается как постановка", False
        else:
            note, eligible = ("Рекомендуется" if r["ev_kzt"] > 0 and r["p_pack"] >= 0.5 else
                              "Не рекомендуется: польза ниже риска непроданной партии"), True
        item = {"sku_id": sku, "sku_name": r["sku_name"], "group": r["group"], "units": round(units, 2),
                "amount_kzt": round(units * price), "kg": round(units * float(r["weight_kg"]), 2),
                "min_pack": int(r["min_pack"]), "min_pack_cost_kzt": round(int(r["min_pack"]) * price),
                "packs_2m": round(2 * units / float(r["min_pack"]), 2), "p_pack": round(float(r["p_pack"]), 3),
                "risk": r["risk"], "eligible": eligible, "expected_value_kzt": round(float(r["ev_kzt"])),
                "note": note, "kind": "scenario"}
        items.append(item)
        if eligible:
            tot["units"] += item["units"]
            tot["amount_kzt"] += item["amount_kzt"]
            tot["kg"] += item["kg"]
            tot["expected_value_kzt"] += item["expected_value_kzt"]
            tot["high_risk"] += int(item["risk"] == "high")
            tot["min_pack_cost_kzt"] += item["min_pack_cost_kzt"]
    base = {"units_month": float(o["units_month"]), "amount_month": float(o["amount_month"]),
            "kg_month": float(o["kg_month"]), "n_skus": int(o["n_skus"]), "kind": "historical"}
    tot = {k: (round(v, 2) if isinstance(v, float) else v) for k, v in tot.items()}
    return {"outlet": outlet_row(o), "baseline": base, "items": items, "totals": tot, "disclaimer": DISCLAIMER}
