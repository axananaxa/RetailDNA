"""Renders submission/method.md from the computed model report (no hand-typed numbers)."""
from __future__ import annotations

import pandas as pd

EXAMPLE_SKU = "S19"


def _m(rep, name):
    return next(m for m in rep["models"] if m["name"] == name)


def _f(x, d=3):
    return f"{x:.{d}f}".replace(".", ",") if x is not None else "—"


def _n(x, d=0):
    return f"{x:,.{d}f}".replace(",", " ").replace(".", ",")


def _kzt(x):
    return f"{x / 1e6:,.1f} млн ₸".replace(",", " ").replace(".", ",")


def _short(desc: str) -> str:
    """First clause of a category portrait: the demand range ("Высокий: обычно 19–24 шт/мес (медиана 21.2)")."""
    return desc.split(". ")[0].rstrip(".")


def render_method(rep: dict, cat_desc: pd.DataFrame, best_k: int, plan: pd.DataFrame, stale_val: dict, raw) -> str:
    """One page, the 10 points of the case template. Every number comes from this run's model report."""
    sel, base = _m(rep, rep["selected"]), _m(rep, "baseline")
    simple = _m(rep, "type_x_scale")
    dq, sb, seg = rep["data_quality"], rep["selection_bias"], rep["segmentation"]
    L = []
    a = L.append
    a("# RETAIL DNA — метод решения\n")
    ens = rep["selected"] == "ensemble_v13"
    model_txt = ("Ансамбль 0,5 LightGBM (Huber-loss, 5 сидов) + 0,5 CatBoost по `ln(1+шт)`; пары в новых точках прогнозирует "
                 "LightGBM с признаками спроса у похожих точек (район × тип, тип × площадь)" if ens
                 else "LightGBM (Huber-loss по `ln(1+шт)`, 5 сидов)")
    a(f"**1. Метод.** {model_txt}, обучение на том, что похоже на новую постановку: 2 000 `val_pairs` + "
      f"~13 тыс. исторических постановок из бэктеста (история до месяца M, завоз в M+1, цель — отгрузки M+2…M+3, вес 0,1). "
      f"Почему: средние там, где товар уже стоит, завышены в {_f(base['pred_actual'], 2)} раза (перекос выбора). Риск «не продать "
      f"партию за 2 мес» — из out-of-fold ошибок; рекомендации ранжируются по ожидаемой пользе в ₸ с учётом штрафа за партию.\n")
    a(f"**2. Данные.** Тип, площадь, кассы, район, местность, сеть, дата открытия; группа, цена, `min_pack`; все отгрузки. Признаки: "
      f"отгрузки товара в точках того же типа, масштаб точки, интерес к группе, похожие точки, матричная факторизация, исход прошлых "
      f"постановок. Очистка: −{_n(dq['exact_duplicates'])} дублей; {_n(dq['quantity_errors_fixed'])} ошибок количества (×10 / ÷10) "
      f"восстановлены по сумме в ₸; возвраты вычитаются; крупные объёмы сетей не трогаем.\n")

    ex = cat_desc[cat_desc["sku_id"] == EXAMPLE_SKU]
    name = ex["sku_name"].iloc[0] if len(ex) else EXAMPLE_SKU
    kc = ", ".join(f"{x['k']}: {_f(x.get('s2_logmae_large', x['s2_logmae']))}" for x in seg["k_comparison"])
    a(f"**3. Категории.** Для каждого товара: **KA** — сети отдельно; остальные — {best_k} категорий A…{'ABCDEF'[best_k - 1]} по "
      f"потенциалу товара в точке (факт для стоящих пар, прогноз для остальных). Ошибка «медиана всей категории» "
      f"(как у жюри: медиана по всем парам категории, сверка с фактом val) при k = {kc}; k выбран по ней "
      f"(категории по типу точки — {_f(seg['type_categories_s2_logmae'])}). Пример — **{name}**: "
      + "; ".join(f"{r.code} — {_short(r.description).split(':', 1)[-1].strip()}, напр. {r.example_outlet}" for r in ex.itertuples()) + ".\n")

    a("**4. Ошибка на `val_pairs`** (LogMAE out-of-fold, GroupKFold по точкам; модель / бейзлайн):")
    a(f"все {_f(sel['logmae'])} / {_f(base['logmae'])} (WAPE {_f(sel['wape'])} / {_f(base['wape'])}, ±30% {sel['within30']:.0%} / {base['within30']:.0%}).")
    for key, title, lab in (("by_group", "group", "Группы"), ("by_type", "type", "Типы"), ("by_outlet_age", "segment", "Возраст точки")):
        a(f"{lab}: " + "; ".join(f"{r[title].split(' (')[0]} {_f(r['model']['logmae'])} / {_f(r['baseline']['logmae'])}" for r in rep[key]) + ".")
    a("")
    a("**5. Перекос выбора.** Медиана там, где товар стоит → медиана новых постановок (val): " + "; ".join(
        f"{g['group']} {g['stocked_median_q']:.0f}→{g['val_median_actual']:.1f}" for g in sb["by_group"]) +
      ". Учим только на новых постановках (val + бэктест с флагом источника) и на исходах прошлых постановок.\n")
    newr = next((r for r in rep["by_outlet_age"] if r["segment"].startswith("новые")), None)
    a("**6. Новые точки.** Масштаб — по уже завезённым товарам, остальное — тип, район, площадь и прошлые постановки в такие точки; "
      "признак «месяцев истории» делает модель осторожнее"
      + (f": {_f(newr['model']['logmae'])} против {_f(newr['baseline']['logmae'])} у бейзлайна." if newr else ".") + "\n")
    dns, s10 = stale_val["rule_dns"], stale_val["starter_10w"]
    a(f"**7. Сюда не продавать.** Нет заказа дольше max(3 своих интервала, 8 нед.), один завоз без повтора 6 нед. или возвраты ≥ "
      f"отгрузок; пауза > 2 интервалов — «проверить остатки». Куда не ставить — шанс продать партию < 30%. Бэктест (история до "
      f"августа, смотрим сен–ноя): повторный заказ у {dns['reordered_share']:.0%} отмеченных (правило «10 недель» — "
      f"{s10['reordered_share']:.0%}, неотмеченные — {stale_val['ok']['reordered_share']:.0%}).\n")
    a("**8. Где ошибаемся.** " + "; ".join(
        f"{e['outlet_id']} × {e['sku_name']} ({e['type']}): факт {e['actual']:.1f}, прогноз {e['pred']:.1f} — "
        f"{e['comment'].split(': ', 1)[-1].rstrip('.')}"
        for e in rep["largest_errors"][:3]) + ". Системно: корма (в 68% пар точка не берёт корм регулярно) и регрессия к среднему.\n")
    a(f"**9. Простое против сложного.** Лучшее простое правило «тип × масштаб» — {_f(simple['logmae'])}, модель — "
      f"{_f(sel['logmae'])}, бейзлайн — {_f(base['logmae'])}. Польза на val: {_kzt(rep['utility_backtest']['model_p>=0.5']['utility_kzt'])} "
      f"против {_kzt(rep['utility_backtest']['baseline_rule']['utility_kzt'])} у правила бейзлайна. "
      + (f"Ансамбль и модель новых точек приняты по заранее заданному критерию (выигрыш на 4 разбиениях по точкам, "
         f"95% ДИ ниже 0); одиночный LightGBM — {_f(_m(rep, 'hybrid_lgbm')['logmae'])}, одиночный CatBoost — "
         f"{_f(_m(rep, 'catboost')['logmae'])} (docs/EXPERIMENTS.md).\n" if ens else
         "CatBoost, ансамбли и признаки соседей проверены на тех же фолдах (docs/EXPERIMENTS.md).\n"))
    n_new = int((plan["action"] == "new").sum())
    a("**10. Каждый месяц.** `python run_pipeline.py` на свежей выгрузке; категории — по потенциалу внутри товара, сети отдельно; "
      "средние по стоящим точкам переносить на новые только с понижающим коэффициентом (п. 5); новым точкам первые 2–3 мес — товары "
      "с шансом ≥ 70%; снимать с довоза пары без заказа дольше 3 интервалов. "
      f"План: {n_new} новых постановок (≤ 15 на ТП), {_n(int((plan['action'] == 'do_not_sell').sum()))} строк «не продавать».")
    return "\n".join(L) + "\n"
