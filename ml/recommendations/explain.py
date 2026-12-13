"""Human-readable explanations (Russian) built from model contributions.

LightGBM per-row SHAP contributions (log space) are summed into six business
concepts. Each concept is rendered as a short sentence with the concrete
numbers behind it. Used by both the submission pipeline (plan.csv reasons)
and the web API (forecast lab, outlet profile).
"""
from __future__ import annotations

import math

import numpy as np
import pandas as pd

CONCEPTS = {
    "type_sku": ["skut_lq", "skut_pen", "sku_lq", "sku_pen", "skuloc_lq", "type", "locality", "group",
                 "price_kzt", "min_pack"],
    "outlet_scale": ["oe", "oe_n", "log_amount_month", "log_units_month", "n_skus", "area_m2", "checkouts",
                     "is_key_account", "price_ratio", "order_interval_days", "naive"],
    "group_affinity": ["oe_group", "n_group_stocked", "gshare_own", "icf_res", "dist_group_res", "loc_group_res"],
    "similar": ["knn_lq", "knn_rate", "mf"],
    "intro": ["intro_t_lq", "intro_lq", "intro_t_fail"],
    "history": ["months_active", "is_new"],
}
CONCEPT_LABELS = {
    "type_sku": "Товар в точках этого типа",
    "outlet_scale": "Масштаб точки",
    "group_affinity": "Интерес точки к группе товара",
    "similar": "Похожие точки",
    "intro": "Прошлые новые постановки",
    "history": "Длина истории точки",
}


def add_concepts(g: pd.DataFrame) -> pd.DataFrame:
    for k, feats in CONCEPTS.items():
        cols = [f"c_{f}" for f in feats if f"c_{f}" in g.columns]
        g[f"k_{k}"] = g[cols].sum(axis=1).astype("float32")
    return g


def _fmt(x: float, d: int = 0) -> str:
    if x is None or (isinstance(x, float) and math.isnan(x)):
        return "—"
    s = f"{x:,.{d}f}".replace(",", " ")
    return s.replace(".", ",")


def _pct(x: float) -> str:
    return f"{x * 100:.0f}%"


def p_text(p: float) -> str:
    """Scenario probability for people: never shows 0% or 100%.

    p_pack is the share of empirical out-of-fold error scenarios in which the
    placement sells one min pack in 2 months - an estimate, not a guarantee.
    On val_pairs the top bin (p >= 0.99) sold a pack in 88 of 88 cases, but the
    number of such pairs is finite, so we print ">=99%" instead of "100%".
    """
    p = float(p)
    if p >= 0.99:
        return "≥99%"
    if p < 0.01:
        return "<1%"
    return f"~{p * 100:.0f}%"


def _u(lq) -> float:
    return float(np.expm1(lq)) if lq is not None and not pd.isna(lq) else float("nan")


def concept_text(k: str, r) -> str:
    t = str(r["type"])
    if k == "type_sku":
        return (f"В точках типа «{t}», где товар уже стоит, его отгрузки — в среднем ~{_fmt(_u(r['skut_lq']))} шт/мес; "
                f"стоит в {_pct(r['skut_pen'])} таких точек")
    if k == "outlet_scale":
        if pd.isna(r.get("oe")):
            return "У точки мало истории — масштаб оценён по типу, площади и первым отгрузкам"
        f = math.exp(r["oe"])
        if f >= 1.1:
            return f"Точка берёт те же товары в {_fmt(f, 1)}× больше, чем типичная точка этого типа"
        if f <= 0.9:
            return f"Точка берёт те же товары в {_fmt(1 / f, 1)}× меньше, чем типичная точка этого типа"
        return "По объёму закупок точка типична для своего типа"
    if k == "group_affinity":
        n = int(r.get("n_group_stocked") or 0)
        if n == 0:
            return f"Точка пока не берёт ни одного товара группы «{r['group']}» — прямого сигнала спроса нет"
        return f"Точка уже берёт {n} тов. группы «{r['group']}» ({_pct(r.get('gshare_own') or 0)} её оборота)"
    if k == "similar":
        if pd.isna(r.get("knn_lq")):
            return "Среди 30 самых похожих точек товар нигде не стоит"
        return (f"У 30 самых похожих точек товар стоит в {_pct(r['knn_rate'])} случаев, "
                f"отгрузки ~{_fmt(_u(r['knn_lq']))} шт/мес")
    if k == "intro":
        if pd.isna(r.get("intro_t_lq")):
            return "Прошлых постановок этого товара в такие точки почти не было"
        fail = r.get("intro_t_fail")
        if pd.isna(fail):
            tail = ""
        elif fail <= 0:
            tail = "; во всех прошлых случаях партия ушла за 2 мес."
        elif fail >= 1:
            tail = "; ни в одном прошлом случае партия не ушла за 2 мес."
        else:
            tail = f"; в {_pct(fail)} прошлых случаев партия не ушла за 2 мес."
        return f"Прошлые новые постановки товара в «{t}»: ~{_fmt(_u(r['intro_t_lq']))} шт/мес на 2–3-й месяц{tail}"
    if k == "history":
        if bool(r.get("is_new")):
            op = r.get("opened_at")
            op = pd.Timestamp(op).strftime("%d.%m.%Y") if op is not None and not pd.isna(op) else "недавно"
            return f"Точка открылась {op}: история {int(r.get('months_active') or 0)} мес., прогноз осторожнее"
        return f"История точки — {int(r.get('months_active') or 0)} мес."
    return ""


def drivers(r, top: int = 4) -> list[dict]:
    items = []
    for k in CONCEPTS:
        c = float(r.get(f"k_{k}", 0.0) or 0.0)
        items.append((k, c))
    items.sort(key=lambda x: -abs(x[1]))
    out = []
    for k, c in items[:top]:
        eff = "up" if c > 0.05 else ("down" if c < -0.05 else "neutral")
        out.append({"concept": k, "label": CONCEPT_LABELS[k], "value": f"{'+' if c >= 0 else '−'}{_pct(abs(math.expm1(c)) if c >= 0 else 1 - math.exp(c))}",
                    "effect": eff, "text": concept_text(k, r)})
    return out


def reason_new(r) -> str:
    d = drivers(r, top=1)[0]
    return (f"{r['sku_name']} в {r['type']} {r['outlet_id']}: ждём ~{_fmt(r['pred_units'])} шт/мес "
            # same rule as amount_kzt in the plan: tenge from units rounded to 0.1 (CLAUDE.md)
            f"(~{_fmt(round(float(r['pred_units']), 1) * r['price_kzt'])} ₸); {d['text'][0].lower() + d['text'][1:]}; "
            f"партия {int(r['min_pack'])} шт уходит за 2 мес в {p_text(r['p_pack'])} сценариев ошибки модели (оценка, не гарантия).")


def summary_text(r) -> str:
    return (f"Ожидаем ~{_fmt(r['pred_units'], 1)} шт/мес (диапазон {_fmt(r['pred_low'], 1)}–{_fmt(r['pred_high'], 1)}). "
            f"Минимальная партия {int(r['min_pack'])} шт уходит за 2 месяца в {p_text(r['p_pack'])} сценариев ошибки модели "
            f"(эмпирическая оценка по проверочным парам, не гарантия).")
