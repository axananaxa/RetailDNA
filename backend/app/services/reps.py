"""Sales reps, supervisors and risk management views."""
from __future__ import annotations

import io

import pandas as pd

from backend.app.services.builders import plan_row, recommendation
from ml.recommendations.explain import p_text
from backend.app.services.overview import new_recs_frame
from backend.app.services.store import Store


def _rep_summary(s: Store, rep_id: str, pl: pd.DataFrame, new: pd.DataFrame) -> dict:
    rep = s.reps.set_index("rep_id").loc[rep_id]
    cur = pl[pl["action"].isin(["current", "verify"])]
    nw = new[new["rep_id"] == rep_id]
    risk = nw["risk"].value_counts()
    return {"rep_id": rep_id, "rep_name": rep["rep_name"], "supervisor_id": rep["supervisor_id"],
            "n_outlets": int((s.outlets["rep_id"] == rep_id).sum()),
            "current_units": float(cur["units"].sum()), "current_amount": float(cur["amount_kzt"].sum()),
            "current_kg": float(cur["kg"].sum()),
            "n_new": int(len(nw)), "new_units": float(nw["pred_units"].sum()),
            "new_amount": float((nw["pred_units"] * nw["price_kzt"]).sum()),
            "new_kg": float((nw["pred_units"] * nw["weight_kg"]).sum()),
            "n_dns": int((pl["action"] == "do_not_sell").sum()), "n_verify": int((pl["action"] == "verify").sum()),
            "risk": {k: int(risk.get(k, 0)) for k in ("low", "medium", "high")}}


def list_reps(s: Store) -> list[dict]:
    if getattr(s, "_reps_cache", None) is None:
        new = new_recs_frame(s)
        s._reps_cache = [_rep_summary(s, r, s.plan[s.plan["rep_id"] == r], new) for r in s.reps["rep_id"]]
    return s._reps_cache


def rep_detail(s: Store, rep_id: str) -> dict | None:
    if rep_id not in set(s.reps["rep_id"]):
        return None
    pl = s.plan[s.plan["rep_id"] == rep_id]
    new = new_recs_frame(s)
    nw = new[new["rep_id"] == rep_id].sort_values("rank")
    cand = s.pairs[(s.pairs["rep_id"] == rep_id) & s.pairs["eligible"] & (s.pairs["ev_kzt"] > 0)]
    cand = cand[~cand.set_index(["outlet_id", "sku_id"]).index.isin(nw.set_index(["outlet_id", "sku_id"]).index)]
    cand = cand.sort_values("ev_kzt", ascending=False).head(30)
    cur = pl[pl["action"] == "current"].sort_values("amount_kzt", ascending=False)
    return {"rep": _rep_summary(s, rep_id, pl, new),
            "current": [plan_row(r) for r in cur.to_dict("records")],
            "new": [recommendation(r) for r in nw.to_dict("records")],
            "do_not_sell": [plan_row(r) for r in pl[pl["action"] == "do_not_sell"].to_dict("records")],
            "verify": [plan_row(r) for r in pl[pl["action"] == "verify"].to_dict("records")],
            "candidates": [recommendation(r, 15 + i + 1) for i, r in enumerate(cand.to_dict("records"))]}


def rep_csv(s: Store, rep_id: str) -> bytes:
    pl = s.plan[s.plan["rep_id"] == rep_id].copy()
    pl["action"] = pl["action"].replace({"verify": "current"})
    cols = {"rep_id": "rep_id", "rep_name": "ТП", "outlet_id": "outlet_id", "outlet_type": "Тип точки",
            "sku_id": "sku_id", "sku_name": "Товар", "action": "action", "units": "units",
            "amount_kzt": "amount_kzt", "kg": "kg", "reason": "reason"}
    order = {"new": 0, "current": 1, "do_not_sell": 2}
    pl = pl.assign(o=pl["action"].map(order)).sort_values(["o", "amount_kzt"], ascending=[True, False])
    buf = io.StringIO()
    pl[list(cols)].rename(columns=cols).to_csv(buf, index=False)
    return ("﻿" + buf.getvalue()).encode("utf-8")


def list_supervisors(s: Store) -> list[dict]:
    reps = list_reps(s)
    out = []
    for sv, grp in pd.DataFrame(reps).groupby("supervisor_id"):
        risk = {k: int(sum(r[k] for r in grp["risk"])) for k in ("low", "medium", "high")}
        out.append({"supervisor_id": sv, "n_reps": int(len(grp)), "n_outlets": int(grp["n_outlets"].sum()),
                    "current_amount": float(grp["current_amount"].sum()), "new_amount": float(grp["new_amount"].sum()),
                    "new_units": float(grp["new_units"].sum()), "n_new": int(grp["n_new"].sum()),
                    "n_dns": int(grp["n_dns"].sum()), "risk": risk})
    return out


def supervisor_detail(s: Store, sv: str) -> dict | None:
    sups = {x["supervisor_id"]: x for x in list_supervisors(s)}
    if sv not in sups:
        return None
    reps = [r for r in list_reps(s) if r["supervisor_id"] == sv]
    ids = {r["rep_id"] for r in reps}
    new = new_recs_frame(s)
    top = new[new["rep_id"].isin(ids)].sort_values("ev_kzt", ascending=False).head(15)
    pl = s.plan[s.plan["rep_id"].isin(ids)]
    dns = pl[pl["action"] == "do_not_sell"].copy()
    # biggest risks: stocked dead products with most frozen history first, then traps
    hist = s.pairs[["outlet_id", "sku_id", "q_hist"]]
    dns = dns.merge(hist, on=["outlet_id", "sku_id"], how="left")
    dns["frozen"] = dns["q_hist"].fillna(0) * dns["price_kzt"]
    top_risks = dns.sort_values("frozen", ascending=False).head(15)
    return {"supervisor": sups[sv], "reps": reps, "top_new": [recommendation(r) for r in top.to_dict("records")],
            "top_risks": [plan_row(r) for r in top_risks.to_dict("records")]}


def risk_view(s: Store, kind: str = "do_not_sell", page: int = 1, page_size: int = 25) -> dict:
    pl = s.plan
    el = s.pairs[s.pairs["eligible"]]
    naive = el[2 * el["baseline_pred"] >= el["min_pack"]]
    pack_risk = naive[naive["p_pack"] < 0.45].sort_values("baseline_pred", ascending=False)
    low_demand = el[(el["pred_units"] < el["min_pack"] / 4)].sort_values("pred_units")
    dns = pl[pl["action"] == "do_not_sell"]
    ver = pl[pl["action"] == "verify"]
    ph = s.pairs_hist
    stocked = ph[ph["n_ship"] >= 3].merge(s.skus[["sku_id", "name"]], on="sku_id")
    irr = []
    for sku, d in stocked.groupby("sku_id"):
        allp = ph[ph["sku_id"] == sku]
        irr.append({"sku_id": sku, "name": d["name"].iloc[0], "group": d["group"].iloc[0],
                    "stale_share": round(float(dns[dns["sku_id"] == sku].shape[0] / max(len(allp), 1)), 3),
                    "cv_interval": round(float(d["gap_cv"].median()), 3), "n_pairs": int(len(allp))})
    irr.sort(key=lambda x: -x["stale_share"])
    frozen = dns.merge(s.pairs[["outlet_id", "sku_id", "q_hist", "stocked"]], on=["outlet_id", "sku_id"])
    frozen_amt = float((frozen.loc[frozen["stocked"], "q_hist"].fillna(0) * frozen.loc[frozen["stocked"], "price_kzt"]).sum())
    summary = {"do_not_sell": int(len(dns)), "verify": int(len(ver)), "pack_risk": int(len(pack_risk)),
               "low_demand": int(len(low_demand)), "frozen_amount_kzt": frozen_amt}
    if kind == "verify":
        src, conv = ver, "plan"
    elif kind == "pack_risk":
        src, conv = pack_risk, "rec"
    elif kind == "low_demand":
        src, conv = low_demand, "rec"
    else:
        src, conv = dns, "plan"
    total = len(src)
    page = max(1, page)
    page_size = max(1, min(200, page_size))
    chunk = src.iloc[(page - 1) * page_size: page * page_size]
    if conv == "plan":
        items = [plan_row(r) for r in chunk.to_dict("records")]
    else:
        items = []
        for r in chunk.to_dict("records"):
            rec = recommendation(r)
            if kind == "pack_risk":
                rec["reason"] = (f"По типу точки ждали бы ~{r['baseline_pred']:.0f} шт/мес, но прогноз ~{r['pred_units']:.1f}: "
                                 f"партия {int(r['min_pack'])} шт уходит за 2 мес лишь в {p_text(r['p_pack'])} сценариев.")
            else:
                rec["reason"] = (f"Ожидается всего ~{r['pred_units']:.1f} шт/мес при минимальной партии {int(r['min_pack'])} шт — "
                                 f"партия пролежит ~{r['min_pack'] / max(r['pred_units'], 0.1):.0f} мес.")
            items.append(rec)
    return {"summary": summary, "irregular_products": irr[:40],
            "items": {"items": items, "total": int(total), "page": page, "page_size": page_size}}
