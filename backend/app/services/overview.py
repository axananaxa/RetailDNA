from __future__ import annotations

from backend.app.core import config
from backend.app.services.builders import recommendation
from backend.app.services.store import Store, clean, records


def meta(s: Store) -> dict:
    m = s.meta
    return {"product_name": config.PRODUCT_NAME, "tagline": config.TAGLINE, "version": config.VERSION,
            "history_start": m["history_start"], "history_end": m["history_end"],
            "forecast_period": m["forecast_period"], "placement_month": m["placement_month"],
            "counts": m["counts"], "generated_at": m["generated_at"]}


def new_recs_frame(s: Store):
    new = s.plan[s.plan["action"] == "new"][["outlet_id", "sku_id", "rank", "reason"]]
    return new.merge(s.pairs, on=["outlet_id", "sku_id"], how="left")


def overview(s: Store) -> dict:
    mt = s.monthly_total
    pl = s.plan
    new = new_recs_frame(s)
    sel = next(m for m in s.report["models"] if m["name"] == s.report["selected"])
    base = next(m for m in s.report["models"] if m["name"] == "baseline")
    kg_hist = float(mt["kg"].sum())
    kpis = {
        "outlets": int(len(s.outlets)),
        "active_outlets": int((s.outlets["n_skus"] > 0).sum()),
        "skus": int(len(s.skus)), "reps": int(len(s.reps)),
        "hist_amount_kzt": float(mt["amount_kzt"].sum()), "hist_units": float(mt["units"].sum()), "hist_kg": kg_hist,
        "monthly_avg_amount_kzt": float(mt["amount_kzt"].mean()),
        "current_pairs": int(pl["action"].isin(["current", "verify"]).sum()),
        "rec_new_count": int(len(new)),
        "rec_new_amount_kzt": float((new["pred_units"] * new["price_kzt"]).sum()),
        "rec_new_units": float(new["pred_units"].sum()),
        "rec_new_kg": float((new["pred_units"] * new["weight_kg"]).sum()),
        "dns_count": int((pl["action"] == "do_not_sell").sum()),
        "verify_count": int((pl["action"] == "verify").sum()),
    }
    mg = s.monthly_group.groupby("group")[["amount_kzt", "units"]].sum()
    tot = mg["amount_kzt"].sum()
    cov = s.products.groupby("group").agg(n_skus=("sku_id", "size"), coverage=("coverage", "mean"))
    groups = [{"group": g, "amount_kzt": float(r.amount_kzt), "units": float(r.units), "share": float(r.amount_kzt / tot),
               "n_skus": int(cov.loc[g, "n_skus"]), "coverage": float(cov.loc[g, "coverage"])} for g, r in mg.iterrows()]
    groups.sort(key=lambda x: -x["amount_kzt"])
    ot = s.outlets.groupby("type").agg(n_outlets=("outlet_id", "size"), amount_kzt=("amount_total", "sum"))
    types = [{"type": t, "n_outlets": int(r.n_outlets), "amount_kzt": float(r.amount_kzt),
              "share": float(r.amount_kzt / ot["amount_kzt"].sum())} for t, r in ot.iterrows()]
    types.sort(key=lambda x: -x["amount_kzt"])
    el = s.pairs[s.pairs["eligible"]]
    risk = []
    for lvl in ("low", "medium", "high"):
        d = el[el["risk"] == lvl]
        risk.append({"risk": lvl, "count": int(len(d)), "amount_kzt": float((d["pred_units"] * d["price_kzt"]).sum())})
    top = new.sort_values("ev_kzt", ascending=False).head(10)
    return {
        "kpis": kpis,
        "monthly": records(mt[["month", "units", "amount_kzt", "kg", "active_outlets"]]),
        "groups": groups, "outlet_types": types, "risk": risk,
        "top_opportunities": [recommendation(r, i + 1) for i, (_, r) in enumerate(top.iterrows())],
        "model": {"logmae": sel["logmae"], "ratio_x": sel["ratio_x"], "baseline_logmae": base["logmae"],
                  "baseline_ratio_x": base["ratio_x"], "wape": sel["wape"], "within30": sel["within30"]},
    }
