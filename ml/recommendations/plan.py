"""Monthly plan per sales rep: current / new / do_not_sell (+ verify, app-only).

Eligibility of a ``new`` row (official rules):
  * outlet belongs to the rep;
  * the SKU was never shipped to the outlet (any document line, raw data);
  * the pair is not in val_pairs.
Ranking: expected utility (KZT) = E[sales if >=1 min pack in 2 months, else
minus the cost of that pack]; only rows with positive expected utility and
P(sell a pack) >= MIN_P are kept, max 15 per rep.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from ml import config
from ml.recommendations.explain import drivers, p_text, reason_new

MIN_P_NEW = 0.5
RECENT_MONTHS = 6


def ever_shipped(ship_raw: pd.DataFrame) -> set:
    return set(zip(ship_raw["outlet_id"], ship_raw["sku_id"]))


# --------------------------------------------------------------------------
# do-not-sell / verify rule for stocked pairs
# --------------------------------------------------------------------------
def stale_flags(pairs: pd.DataFrame, outlets: pd.DataFrame) -> pd.DataFrame:
    """Rhythm-aware staleness. Returns pairs with columns flag in {ok, verify, dns} and why."""
    p = pairs.merge(outlets[["outlet_id", "order_interval_days"]], on="outlet_id", how="left")
    own = p["gap_median"].where(p["n_ship"] >= 3)
    rhythm = own.fillna(p["order_interval_days"]).fillna(21).clip(lower=7)
    p["rhythm_days"] = rhythm
    dsl = p["days_since_last"]
    single = (p["n_ship"] == 1) & (dsl > 42)
    dead = (dsl > np.maximum(3 * rhythm, 56))
    no_net = p["units"] <= 0
    verify = (~dead & ~single) & (dsl > np.maximum(2 * rhythm, 35))
    p["flag"] = np.where(single | dead | no_net, "dns", np.where(verify, "verify", "ok"))
    why = np.where(no_net, "возвраты перекрыли отгрузки",
          np.where(single, "был один завоз, повторного заказа нет уже " + dsl.astype(int).astype(str) + " дн.",
          np.where(dead, "нет заказов " + dsl.astype(int).astype(str) + " дн. при обычном ритме ~" + rhythm.round().astype(int).astype(str) + " дн.",
          np.where(verify, "пауза " + dsl.astype(int).astype(str) + " дн. — вдвое дольше обычного ритма ~" + rhythm.round().astype(int).astype(str) + " дн.", ""))))
    p["why"] = why
    return p


def validate_stale_rule(clean: pd.DataFrame, outlets: pd.DataFrame, skus: pd.DataFrame, cutoff: str = "2026-08") -> dict:
    """Backtest: apply the rule on history up to ``cutoff`` and check what really
    happened in the following 3 months. A flagged pair that was shipped again
    is a false alarm (the rule would have cut a selling product)."""
    from ml.features.history import build_history
    h = build_history(clean, outlets, skus, cutoff_month=cutoff)
    f = stale_flags(h.pairs, h.outlets)
    after = clean[(clean["month"] > cutoff) & (~clean["is_return"])]
    later = after.groupby(["outlet_id", "sku_id"])["units"].sum()
    f["later_units"] = [later.get((a, b), 0.0) for a, b in zip(f["outlet_id"], f["sku_id"])]
    f["reordered"] = f["later_units"] > 0
    # starter rule: last shipment older than 10 weeks
    f["starter_flag"] = f["days_since_last"] > 70
    out = {"cutoff": cutoff, "horizon_months": 3, "pairs": int(len(f))}
    for name, m in {"rule_dns": f["flag"] == "dns", "rule_verify": f["flag"] == "verify",
                    "starter_10w": f["starter_flag"], "ok": f["flag"] == "ok"}.items():
        out[name] = {"flagged": int(m.sum()),
                     "reordered_share": round(float(f.loc[m, "reordered"].mean()), 3) if m.any() else None,
                     "later_units_per_pair": round(float(f.loc[m, "later_units"].mean()), 2) if m.any() else None}
    return out


# --------------------------------------------------------------------------
def build_plan(h, grid: pd.DataFrame, ship_raw: pd.DataFrame, val: pd.DataFrame, reps: pd.DataFrame,
               max_new: int = config.MAX_NEW_PER_REP) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Returns (plan, candidates, stale) where candidates are all eligible pairs scored."""
    skus = h.skus.set_index("sku_id")
    rep_name = reps.set_index("rep_id")["rep_name"]
    o = h.outlets.set_index("outlet_id")

    # ---- current ----------------------------------------------------------
    stale = stale_flags(h.pairs, h.outlets)
    mp = h.monthly_pair
    recent_months = h.months[-RECENT_MONTHS:]
    rec = mp[mp["month"].isin(recent_months)].groupby(["outlet_id", "sku_id"])["units"].sum()
    stale["recent_units"] = [rec.get((a, b), 0.0) for a, b in zip(stale["outlet_id"], stale["sku_id"])]
    first_m = stale["first"].dt.strftime("%Y-%m")
    span = np.where(first_m <= recent_months[0], RECENT_MONTHS,
                    stale["months_active"].clip(upper=RECENT_MONTHS))
    stale["rate"] = (stale["recent_units"] / span).clip(lower=0)
    stale["rep_id"] = stale["outlet_id"].map(o["rep_id"])
    stale["price_kzt"] = stale["sku_id"].map(skus["price_kzt"])
    stale["weight_kg"] = stale["sku_id"].map(skus["weight_kg"])
    stale["sku_name"] = stale["sku_id"].map(skus["name"])
    stale["type"] = stale["outlet_id"].map(o["type"])

    cur = stale[stale["flag"] != "dns"].copy()
    cur["action"] = np.where(cur["flag"] == "verify", "verify", "current")
    cur["units"] = cur["rate"]
    cur["reason"] = np.where(
        cur["flag"] == "verify",
        "Проверить остатки на полке: " + cur["why"],
        "Товар уже стоит: ~" + cur["rate"].round(1).astype(str).str.replace(".", ",") + " шт/мес за последние месяцы, заказ раз в ~"
        + cur["rhythm_days"].round().astype(int).astype(str) + " дн.")
    cur["risk"] = np.where(cur["flag"] == "verify", "medium", None)

    dns_cur = stale[stale["flag"] == "dns"].copy()
    dns_cur["action"] = "do_not_sell"
    dns_cur["units"] = 0.0
    dns_cur["reason"] = "Без движения: " + dns_cur["why"] + ". Не довозить, предложить замену."
    dns_cur["risk"] = "high"

    # ---- new candidates -----------------------------------------------------
    shipped = ever_shipped(ship_raw)
    valset = set(zip(val["outlet_id"], val["sku_id"]))
    g = grid
    key = list(zip(g["outlet_id"], g["sku_id"]))
    elig = np.array([(k not in shipped) and (k not in valset) for k in key])
    cand = g[elig].copy()
    cand["rep_id"] = cand["rep_id"].astype(str)
    cand["sku_name"] = cand["sku_id"].astype(str).map(skus["name"])
    cand["weight_kg"] = cand["sku_id"].astype(str).map(skus["weight_kg"])
    cand = cand.sort_values("ev_kzt", ascending=False)
    good = cand[(cand["ev_kzt"] > 0) & (cand["p_pack"] >= MIN_P_NEW)]
    new = good.groupby("rep_id").head(max_new).copy()
    new["rank"] = new.groupby("rep_id").cumcount() + 1
    new["action"] = "new"
    new["units"] = new["pred_units"]
    new["reason"] = [reason_new(r) for _, r in new.iterrows()]

    # ---- do-not-place: tempting by the naive rule, risky by our model ------
    trap = cand[(2 * cand["baseline_pred"] >= cand["min_pack"]) & (cand["p_pack"] < 0.3)].copy()
    trap["naive_value"] = trap["baseline_pred"] * trap["price_kzt"]
    trap = trap.sort_values("naive_value", ascending=False).groupby("rep_id").head(10)
    trap["action"] = "do_not_sell"
    trap["units"] = 0.0
    trap["risk"] = "high"
    trap["reason"] = [
        (f"Не ставить: по типу точки ждали бы ~{r.baseline_pred:.0f} шт/мес, но наш прогноз ~{r.pred_units:.1f} шт/мес — "
         f"партия {int(r.min_pack)} шт за 2 мес уходит лишь в {p_text(r.p_pack)} сценариев.")
        for r in trap.itertuples()
    ]

    cols = ["rep_id", "outlet_id", "sku_id", "action", "units", "reason", "risk"]
    plan = pd.concat([
        cur.assign(outlet_id=cur["outlet_id"].astype(str), sku_id=cur["sku_id"].astype(str))[cols],
        new.assign(outlet_id=new["outlet_id"].astype(str), sku_id=new["sku_id"].astype(str))[cols + ["rank"]],
        dns_cur.assign(outlet_id=dns_cur["outlet_id"].astype(str), sku_id=dns_cur["sku_id"].astype(str))[cols],
        trap.assign(outlet_id=trap["outlet_id"].astype(str), sku_id=trap["sku_id"].astype(str))[cols],
    ], ignore_index=True)
    plan["price_kzt"] = plan["sku_id"].map(skus["price_kzt"])
    plan["weight_kg"] = plan["sku_id"].map(skus["weight_kg"])
    plan["units"] = plan["units"].astype(float).round(1)
    plan["amount_kzt"] = (plan["units"] * plan["price_kzt"]).round(0)
    plan["kg"] = (plan["units"] * plan["weight_kg"]).round(2)
    plan["rep_name"] = plan["rep_id"].map(rep_name)
    return plan, cand, stale
