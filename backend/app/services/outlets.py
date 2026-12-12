from __future__ import annotations

import numpy as np
import pandas as pd

from backend.app.services.builders import outlet_row, recommendation
from ml.recommendations.explain import p_text
from backend.app.services.store import Store, clean

SORTABLE = {"outlet_id", "type", "district", "locality", "area_m2", "checkouts", "n_skus", "units_month",
            "amount_month", "kg_month", "potential_amount", "n_opportunities", "n_dns", "rep_id", "opened_at"}


def filters(s: Store) -> dict:
    o = s.outlets
    reps = s.reps.sort_values("rep_id")
    return {
        "types": sorted(o["type"].unique().tolist()),
        "districts": sorted(o["district"].unique().tolist()),
        "localities": sorted(o["locality"].unique().tolist()),
        "groups": sorted(s.skus["group"].unique().tolist()),
        "reps": [{"rep_id": r.rep_id, "rep_name": r.rep_name, "supervisor_id": r.supervisor_id} for r in reps.itertuples()],
        "supervisors": sorted(s.reps["supervisor_id"].unique().tolist()),
    }


def list_outlets(s: Store, search=None, type=None, district=None, locality=None, rep_id=None, supervisor_id=None,
                 key_account=None, is_new=None, group=None, sort="amount_month", order="desc", page=1, page_size=25):
    df = s.outlet_rows
    m = np.ones(len(df), dtype=bool)
    if search:
        q = search.strip().upper()
        m &= df["outlet_id"].str.upper().str.contains(q, regex=False) | df["rep_name"].str.upper().str.contains(q, regex=False)
    for col, val in (("type", type), ("district", district), ("locality", locality), ("rep_id", rep_id),
                     ("supervisor_id", supervisor_id), ("top_group", group)):
        if val:
            m &= df[col] == val
    if key_account in (0, 1):
        m &= df["is_key_account"] == bool(key_account)
    if is_new in (0, 1):
        m &= df["is_new"] == bool(is_new)
    d = df[m]
    if sort not in SORTABLE:
        sort = "amount_month"
    d = d.sort_values(sort, ascending=(order == "asc"), na_position="last", kind="mergesort")
    total = len(d)
    page = max(1, page)
    page_size = max(1, min(200, page_size))
    chunk = d.iloc[(page - 1) * page_size: page * page_size]
    return {"items": [outlet_row(r) for r in chunk.to_dict("records")], "total": int(total), "page": page,
            "page_size": page_size}


STATUS_ORDER = {"current": 0, "verify": 1, "do_not_sell": 2, "recommended": 3, "opportunity": 4, "validation": 5,
                "not_recommended": 6}


def outlet_profile(s: Store, outlet_id: str) -> dict | None:
    if outlet_id not in s.o_idx.index:
        return None
    o = s.o_idx.loc[outlet_id]
    od = o.to_dict()
    months = s.months
    mo = s.monthly_outlet[s.monthly_outlet["outlet_id"] == outlet_id].set_index("month")
    monthly = [{"month": m, "units": float(mo["units"].get(m, 0.0)), "amount_kzt": float(mo["amount_kzt"].get(m, 0.0)),
                "kind": "historical"} for m in months]

    # group profile vs peers of same type
    mog = s.monthly_outlet_group
    own = mog[mog["outlet_id"] == outlet_id].groupby("group")["amount_kzt"].sum()
    peers = s.outlets.loc[(s.outlets["type"] == o["type"]), "outlet_id"]
    pg = mog[mog["outlet_id"].isin(peers)].groupby(["outlet_id", "group"])["amount_kzt"].sum().unstack(fill_value=0)
    pshare = pg.div(pg.sum(axis=1).replace(0, np.nan), axis=0).mean()
    tot = own.sum()
    groups, dna = [], []
    for g in sorted(s.skus["group"].unique()):
        share = float(own.get(g, 0.0) / tot) if tot > 0 else 0.0
        ps = float(pshare.get(g, 0.0))
        groups.append({"group": g, "amount_kzt": float(own.get(g, 0.0)), "share": share, "peer_share": ps})
        idx = share / ps if ps > 0 else 0.0
        lbl = "выше типичного" if idx >= 1.2 else ("ниже типичного" if idx <= 0.8 else "как у похожих")
        dna.append({"group": g, "index": round(idx, 2), "label": lbl})

    # all 40 products
    pp = s.pairs[s.pairs["outlet_id"] == outlet_id]
    plan = s.plan[s.plan["outlet_id"] == outlet_id].set_index("sku_id")
    ph = s.pairs_hist[s.pairs_hist["outlet_id"] == outlet_id].set_index("sku_id")
    products = []
    for r in pp.to_dict("records"):
        sku = r["sku_id"]
        pr = plan.loc[sku] if sku in plan.index else None
        if isinstance(pr, pd.DataFrame):
            pr = pr.iloc[0]
        action = pr["action"] if pr is not None else None
        stocked = bool(r["stocked"])
        if action in ("current", "verify"):
            status, units, kind = action, float(pr["units"]), "historical"
        elif action == "do_not_sell":
            status, units, kind = "do_not_sell", float(r["q_hist"] or 0) if stocked else float(r["pred_units"]), \
                ("historical" if stocked else "forecast")
        elif action == "new":
            status, units, kind = "recommended", float(r["pred_units"]), "forecast"
        elif r["is_val"]:
            status, units, kind = "validation", float(r["pred_units"]), "forecast"
        elif stocked:
            status, units, kind = "current", float(r["q_hist"] or 0), "historical"
        elif r["eligible"] and r["risk"] != "high" and r["ev_kzt"] > 0:
            status, units, kind = "opportunity", float(r["pred_units"]), "forecast"
        else:
            status, units, kind = "not_recommended", float(r["pred_units"]), "forecast"
        hist = ph.loc[sku] if sku in ph.index else None
        reason = pr["reason"] if pr is not None else (
            "Прогноз для новой постановки" if not stocked else "Товар стоит в точке")
        if status == "not_recommended":
            reason = (f"Низкий шанс продать партию {int(r['min_pack'])} шт за 2 мес ({p_text(r['p_pack'])} сценариев)"
                      if r["p_pack"] < 0.5 else "Ожидаемая польза ниже стоимости риска")
        elif status == "opportunity":
            reason = f"Можно поставить: ~{r['pred_units']:.1f} шт/мес, партия уходит в {p_text(r['p_pack'])} сценариев"
        elif status == "validation":
            reason = "Проверочная пара (val_pairs): в рекомендации не включается по правилам кейса"
        products.append({
            "sku_id": sku, "sku_name": r["sku_name"], "group": r["group"], "price_kzt": float(r["price_kzt"]),
            "min_pack": int(r["min_pack"]), "status": status, "units": round(units, 2),
            "amount_kzt": round(units * float(r["price_kzt"])), "kind": kind,
            "category": r["category"], "category_label": r["category_label"],
            "risk": r["risk"] if kind == "forecast" else (pr["risk"] if pr is not None and isinstance(pr["risk"], str) else None),
            "p_pack": round(float(r["p_pack"]), 3) if kind == "forecast" else None,
            "last_shipment": clean(hist["last"]) if hist is not None else None,
            "n_shipments": int(hist["n_ship"]) if hist is not None else 0,
            "reason": reason,
        })
    products.sort(key=lambda x: (x["group"], STATUS_ORDER.get(x["status"], 9), -x["units"]))

    el = pp[pp["eligible"] & (pp["ev_kzt"] > 0)].sort_values("ev_kzt", ascending=False).head(10)
    newr = s.plan[(s.plan["outlet_id"] == outlet_id) & (s.plan["action"] == "new")].set_index("sku_id")
    recs = []
    for i, r in enumerate(el.to_dict("records")):
        if r["sku_id"] in newr.index:
            r["reason"] = newr.loc[r["sku_id"], "reason"]
        recs.append(recommendation(r, i + 1))

    sim = s.similar[s.similar["outlet_id"] == outlet_id].sort_values("rank")
    similar = []
    for r in sim.itertuples():
        n = s.o_idx.loc[r.neighbor_id]
        similar.append({"outlet_id": r.neighbor_id, "type": n["type"], "district": n["district"],
                        "similarity": round(float(r.similarity), 3), "amount_month": float(n["amount_month"]),
                        "n_skus": int(n["n_skus"])})

    risks = []
    for sku, pr in plan.iterrows():
        if pr["action"] in ("do_not_sell", "verify"):
            risks.append({"sku_id": sku, "sku_name": pr["sku_name"], "kind": pr["action"], "message": pr["reason"]})
    if od.get("is_new"):
        risks.append({"sku_id": None, "sku_name": None, "kind": "new_outlet",
                      "message": f"Точка открылась {od.get('opened_at')}: история короткая, прогнозы менее точны (ошибка выше на ~15%)."})
    return {"outlet": outlet_row(od, extended=True), "monthly": monthly, "groups": groups, "dna": dna,
            "products": products, "recommendations": recs, "similar": similar, "risks": risks}
