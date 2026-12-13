"""End-to-end pipeline: raw CSV -> clean -> features -> models -> categories ->
plan -> reports -> artifacts/ (for the web app) and submission/ (official files).
"""
from __future__ import annotations

import json
import time
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd

from ml import config
from ml.evaluation.metrics import breakdown, score
from ml.features.history import build_history
from ml.features.pair_features import FEATURE_LABELS, build_grid_features
from ml.models.baseline import OfficialBaseline
from ml.models.forecaster import Forecaster, build_backtest
from ml.preprocessing.clean import clean_shipments
from ml.preprocessing.load import load_raw
from ml.recommendations.explain import add_concepts
from ml.recommendations.plan import build_plan, ever_shipped, validate_stale_rule
from ml.recommendations.risk import score_pairs
from ml.segmentation import categories as seg


def log(msg: str, t0: float) -> None:
    print(f"[{time.time() - t0:7.1f}s] {msg}", flush=True)


def _to_builtin(o):
    if isinstance(o, dict):
        return {str(k): _to_builtin(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_to_builtin(v) for v in o]
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.floating,)):
        return None if np.isnan(o) else float(o)
    if isinstance(o, float) and np.isnan(o):
        return None
    if isinstance(o, (pd.Timestamp,)):
        return o.strftime("%Y-%m-%d")
    if isinstance(o, np.ndarray):
        return _to_builtin(o.tolist())
    return o


def write_json(path: Path, obj) -> None:
    path.write_text(json.dumps(_to_builtin(obj), ensure_ascii=False, indent=1), encoding="utf-8")


def similar_outlets(h, k: int = 10) -> pd.DataFrame:
    p = h.pairs[h.pairs["n_ship"] >= 2]
    ids = h.outlets["outlet_id"].to_numpy()
    skus = h.skus["sku_id"].to_numpy()
    M = p.pivot_table(index="outlet_id", columns="sku_id", values="lq", fill_value=0).reindex(
        index=ids, columns=skus, fill_value=0).to_numpy()
    n = np.linalg.norm(M, axis=1, keepdims=True)
    Mn = np.divide(M, n, out=np.zeros_like(M), where=n > 0)
    S = Mn @ Mn.T
    np.fill_diagonal(S, -1)
    nn = np.argsort(-S, axis=1)[:, :k]
    rows = [(ids[i], ids[j], float(S[i, j]), r + 1) for i in range(len(ids)) for r, j in enumerate(nn[i])]
    return pd.DataFrame(rows, columns=["outlet_id", "neighbor_id", "similarity", "rank"])


def related_products(h) -> pd.DataFrame:
    p = h.pairs[h.pairs["n_ship"] >= 2]
    B = pd.crosstab(p["outlet_id"], p["sku_id"]).clip(upper=1)
    n = len(h.outlets)
    co = B.T @ B
    pa = B.sum() / n
    rows = []
    for a in co.index:
        for b in co.columns:
            if a == b or co.loc[a, a] == 0:
                continue
            both = co.loc[a, b] / n
            lift = both / (pa[a] * pa[b]) if pa[a] * pa[b] > 0 else 0
            rows.append((a, b, float(lift), float(co.loc[a, b] / co.loc[a, a])))
    return pd.DataFrame(rows, columns=["sku_id", "other_id", "lift", "co_share"])


def run(data_dir: Path | None = None, out_artifacts: Path | None = None, out_sub: Path | None = None,
        fast: bool = False) -> dict:
    t0 = time.time()
    art = Path(out_artifacts or config.ARTIFACTS)
    sub = Path(out_sub or config.SUBMISSION)
    art.mkdir(parents=True, exist_ok=True)
    sub.mkdir(parents=True, exist_ok=True)
    np.random.seed(config.SEED)

    raw = load_raw(data_dir)
    log(f"loaded: {len(raw.outlets)} outlets, {len(raw.skus)} skus, {len(raw.ship):,} lines", t0)
    clean, crep = clean_shipments(raw.ship, raw.skus)
    log("cleaned", t0)

    h = build_history(clean, raw.outlets, raw.skus)
    grid = build_grid_features(h)
    item_sim = grid.attrs.pop("item_sim", None)
    log(f"features: {grid.shape}", t0)

    bl = OfficialBaseline(raw.ship, raw.outlets, raw.skus)
    base_val = bl.predict(raw.val)
    grid["baseline_pred"] = bl.predict(grid[["outlet_id", "sku_id"]].astype(str))

    bt = build_backtest(clean, raw.outlets, raw.skus)
    log(f"backtest placements: {len(bt)}", t0)

    fc = Forecaster(seeds=2 if fast else 5)
    res = fc.fit_predict(raw.val, grid, bt, base_val)
    grid = res.grid
    log(f"forecaster trained (OOF + final); CatBoost processes: {fc.parallel_plan or 'n/a'}", t0)
    for c in res.comparison:
        print(f"   {c['name']:24s} logMAE={c['logmae']:.4f} ratio={c['ratio_x']:.3f} WAPE={c['wape']:.3f} "
              f"±30%={c['within30']:.3f} pred/act={c['pred_actual']:.3f}")

    risk = score_pairs(grid, res.residuals)
    grid = pd.concat([grid, risk], axis=1)
    grid = add_concepts(grid)
    log("risk + explanations", t0)

    # ---------------- segmentation ----------------------------------------
    grid["potential"] = seg.potential_estimate(grid)
    oof = res.oof.copy()
    oof_grid = grid[["outlet_id", "sku_id", "stocked", "is_key_account", "q_hist", "n_ship", "months_active"]].copy()
    vv = oof.merge(oof_grid, on=["outlet_id", "sku_id"], how="left", suffixes=("", "_g"))
    vv["sku_id"] = vv["sku_id"].astype(str)
    vv["pot_oof"] = vv[f"pred_{res.selected}"]
    k_cmp = []
    th_all = {}
    for k in (3, 4, 5, 6):
        th = seg.thresholds(grid, "pred_units", k)
        th_all[k] = th
        vv[f"cat{k}"] = seg.assign(vv, vv["pot_oof"], th, k)
        gcat = seg.assign(grid, grid["potential"], th, k)
        k_cmp.append({"k": k, "s2_logmae": round(seg.s2_proxy(vv, f"cat{k}"), 4),
                      "s2_logmae_large": round(seg.s2_proxy_large(grid, gcat, vv, f"cat{k}"), 4)})
    vv["cat_type"] = np.where(vv["is_key_account"] == 1, "KA", vv["type"].astype(str))
    s2_type = round(seg.s2_proxy(vv, "cat_type"), 4)
    # v1.5: k is chosen by the large-cell proxy (closer to the official S2; see segmentation.s2_proxy_large, E18)
    best_k = min(k_cmp, key=lambda r: r["s2_logmae_large"])["k"]
    grid["category"] = seg.assign(grid, grid["potential"], th_all[best_k], best_k)
    cat_desc = seg.describe(grid, "category", "potential", best_k, h.outlets, h.skus)
    log(f"segmentation: k={best_k} {k_cmp} (type baseline {s2_type})", t0)

    # stability: drop the most recent month and recompute everything
    stability = {}
    if not fast:
        h2 = build_history(clean, raw.outlets, raw.skus, cutoff_month="2026-10")
        g2 = build_grid_features(h2)
        g2.attrs.pop("item_sim", None)
        g2["baseline_pred"] = 0.0
        bt2 = build_backtest(clean[clean["month"] <= "2026-10"], raw.outlets, raw.skus)
        r2 = Forecaster(seeds=2, contributions=False).fit_predict(raw.val, g2, bt2, base_val)   # explanations unused here
        g2 = r2.grid
        g2["potential"] = seg.potential_estimate(g2)
        th2 = seg.thresholds(g2, "pred_units", best_k)
        g2["category"] = seg.assign(g2, g2["potential"], th2, best_k)
        m = grid[["outlet_id", "sku_id", "category", "is_new", "stocked"]].merge(
            g2[["outlet_id", "sku_id", "category"]], on=["outlet_id", "sku_id"], suffixes=("", "_prev"))
        nk = m[m["category"] != "KA"]
        lvl = {c: i for i, c in enumerate(seg.LETTERS)}
        jump = (nk["category"].map(lvl) - nk["category_prev"].map(lvl)).abs()
        stability = {
            "pairs": int(len(nk)),
            "changed_share": round(float((jump > 0).mean()), 4),
            "changed_2plus_share": round(float((jump > 1).mean()), 4),
            "changed_share_new_outlets": round(float((jump[nk["is_new"] == 1] > 0).mean()), 4),
            "changed_share_established": round(float((jump[nk["is_new"] == 0] > 0).mean()), 4),
            "changed_share_stocked": round(float((jump[nk["stocked"]] > 0).mean()), 4),
            "changed_share_not_stocked": round(float((jump[~nk["stocked"]] > 0).mean()), 4),
            "outlets_changed_any": int(nk.loc[jump > 0, "outlet_id"].nunique()),
            "val_logmae_without_last_month": score(r2.oof[f"pred_{r2.selected}"], r2.oof["y"])["logmae"],
        }
        log(f"stability: {stability}", t0)

    # ---------------- eligibility -------------------------------------------
    shipped = ever_shipped(raw.ship)
    vmap = dict(zip(zip(raw.val["outlet_id"], raw.val["sku_id"]), raw.val["units_per_month"]))
    keys = list(zip(grid["outlet_id"].astype(str), grid["sku_id"].astype(str)))
    grid["is_val"] = [k in vmap for k in keys]
    grid["val_actual"] = [vmap.get(k, np.nan) for k in keys]
    grid["eligible"] = [(k not in shipped) and (k not in vmap) for k in keys]

    # ---------------- plan --------------------------------------------------
    plan, cand, stale = build_plan(h, grid, raw.ship, raw.val, raw.reps)
    stale_val = validate_stale_rule(clean, raw.outlets, raw.skus, cutoff="2026-08")
    log(f"plan: {plan['action'].value_counts().to_dict()}", t0)

    # utility backtest on val (OOF): what would recommending val pairs by our rule earn?
    vu = vv.merge(raw.skus[["sku_id", "price_kzt", "min_pack"]], on="sku_id", suffixes=("", "_s"))
    vu["succ"] = 2 * vu["y"] >= vu["min_pack"]
    vu["util"] = np.where(vu["succ"], vu["y"] * vu["price_kzt"], -vu["min_pack"] * vu["price_kzt"])
    bpred = vu["pred_baseline"]
    util = {
        "all_val_pairs": {"n": int(len(vu)), "utility_kzt": float(vu["util"].sum()), "success_share": float(vu["succ"].mean())},
        "baseline_rule": {"n": int((2 * bpred >= vu["min_pack"]).sum()),
                          "utility_kzt": float(vu.loc[2 * bpred >= vu["min_pack"], "util"].sum()),
                          "success_share": float(vu.loc[2 * bpred >= vu["min_pack"], "succ"].mean())},
    }
    for thr in (0.5, 0.6, 0.7):
        sel = vu["p_pack_oof"] >= thr
        util[f"model_p>={thr}"] = {"n": int(sel.sum()), "utility_kzt": float(vu.loc[sel, "util"].sum()),
                                   "success_share": float(vu.loc[sel, "succ"].mean()) if sel.any() else None}

    # ---------------- reports ---------------------------------------------
    report = build_model_report(res, vv, raw, h, grid, k_cmp, best_k, s2_type, stability, crep, stale_val,
                                util, cand)
    write_json(art / "model_report.json", report)

    # ---------------- artifacts --------------------------------------------
    write_artifacts(art, raw, clean, h, grid, plan, cat_desc, res, item_sim, crep)
    log("artifacts written", t0)

    # ---------------- submission -------------------------------------------
    write_submission(sub, raw, grid, plan, report, cat_desc, best_k, stale_val)
    log(f"submission written to {sub}", t0)
    write_analytics(report, raw, clean)
    log(f"total runtime {time.time() - t0:.0f}s", t0)
    return report


def write_analytics(report: dict, raw, clean) -> None:
    """Human-readable data-quality and EDA summary in analytics/."""
    config.ANALYTICS.mkdir(exist_ok=True)
    dq = report["data_quality"]
    o = raw.outlets
    lines = ["# Отчёт о качестве данных и очистке", "",
             "Сгенерировано `run_pipeline.py` — цифры из этого запуска.", "",
             "| Проверка | Строк / значение | Решение |", "|---|---|---|",
             f"| Строк в shipments.csv | {dq['raw_rows']:,} | — |",
             f"| Полные дубли строк документа | {dq['exact_duplicates']:,} | удалены |",
             f"| Количество не согласовано с суммой (опечатка ×10) | {dq['quantity_errors_x10']:,} | штуки восстановлены из суммы |",
             f"| Количество занижено (потеряна цифра / 0 шт) | {dq['quantity_errors_div10']:,} (из них 0 шт: {dq['zero_unit_rows']:,}) | штуки восстановлены из суммы |",
             f"| Штук в ошибочных строках до → после | {dq['quantity_error_units_before']:,.0f} → {dq['quantity_error_units_after']:,.0f} | — |",
             f"| Возвраты | {dq['returns_rows']:,} строк, {dq['returns_units']:,.0f} шт | вычитаются из отгрузок |",
             f"| Строк не кратно min_pack после очистки | {dq['non_pack_multiple_rows_after']:,} | оставлены |",
             f"| Всего штук до → после | {dq['units_raw_total']:,.0f} → {dq['units_clean_total']:,.0f} | — |",
             f"| Точек без площади / касс | {int(o['area_m2'].isna().sum())} / {int(o['checkouts'].isna().sum())} | признак пропуска для модели |",
             f"| Недавно открытых точек | {int(o['opened_at'].notna().sum())} | отдельный разрез ошибки |",
             "", "Выбросы: после исправления опечаток крупнейшие строки принадлежат сетям (до ~5 500 шт корма в одном документе) — "
             "это устойчивый объём, а не ошибка; удалять их нельзя.", "",
             "Примеры исправлений:", "", "| doc_id | sku | было шт | стало шт | сумма ₸ | цена ₸ |", "|---|---|---|---|---|---|"]
    for e in dq["examples"]:
        lines.append(f"| {e['doc_id']} | {e['sku_id']} | {e['units_raw']:.0f} | {e['units_fixed']:.0f} | {e['amount_kzt']:.0f} | {e['price_kzt']:.0f} |")
    (config.ANALYTICS / "data_quality.md").write_text("\n".join(lines).replace(",", " ") + "\n", encoding="utf-8")


def build_model_report(res, vv, raw, h, grid, k_cmp, best_k, s2_type, stability, crep, stale_val, util, cand):
    oof = res.oof
    sel = res.selected
    oof["segment_age"] = np.where(oof["is_new"] == 1, "новые точки (открылись сен–ноя 2026)", "давно работающие")
    oof["group_hist"] = np.where(oof["n_group_stocked"] > 0, "точка уже берёт товары группы", "группа для точки новая")
    cols = {"model": f"pred_{sel}", "baseline": "pred_baseline"}

    def bd(key):
        out = []
        for row in breakdown(oof, key, cols):
            out.append({key if key != "segment_age" else "segment": row[key], "n": row["n"],
                        "model": row["model"], "baseline": row["baseline"]})
        return out

    oof["abs_log_err"] = (np.log1p(oof[f"pred_{sel}"]) - np.log1p(oof["y"])).abs()
    big = oof.sort_values("abs_log_err", ascending=False).head(15)
    skus = raw.skus.set_index("sku_id")
    errs = []
    for r in big.itertuples():
        pred = getattr(r, f"pred_{sel}")
        if r.y > pred:
            if r.n_group_stocked == 0:
                cm = "Недооценка: точка не брала ни одного товара этой группы — в истории не было сигнала спроса."
            elif r.is_new == 1:
                cm = "Недооценка: новая точка с короткой историей, реальный масштаб оказался выше."
            else:
                cm = "Недооценка: спрос в точке на этот товар заметно выше, чем у похожих точек."
        else:
            if r.y == 0:
                cm = "Переоценка: отгрузок товара в точку не было совсем — такие нули модель предсказать не может."
            else:
                cm = "Переоценка: точка похожа на хорошие для товара, но реальный спрос оказался низким."
        errs.append({"outlet_id": r.outlet_id, "sku_id": r.sku_id, "sku_name": skus.loc[r.sku_id, "name"],
                     "type": str(r.type), "group": str(r.group), "actual": float(r.y), "pred": round(float(pred), 2),
                     "abs_log_err": round(float(r.abs_log_err), 3), "comment": cm})

    # ---- selection bias ----------------------------------------------------
    p = h.pairs[h.pairs["n_ship"] >= 2].merge(raw.outlets[["outlet_id", "type"]], on="outlet_id")
    sb_group = []
    for gname, d in oof.groupby("group", observed=True):
        st = p[p["group"] == gname]
        intro = h.intro[h.intro["group"] == gname]
        sb_group.append({
            "group": str(gname),
            "stocked_median_q": round(float(st["q"].median()), 2),
            "intro_median_m23": round(float(intro["y23"].median()), 2),
            "val_median_actual": round(float(d["y"].median()), 2),
            "baseline_pred_actual": round(float(d["pred_baseline"].sum() / d["y"].sum()), 3),
            "model_pred_actual": round(float(d[f"pred_{sel}"].sum() / d["y"].sum()), 3),
            "log_gap_stocked_vs_new": round(float(np.mean(np.log1p(d["pred_baseline"]) - np.log1p(d["y"]))), 3),
        })
    b = next(c for c in res.comparison if c["name"] == "baseline")
    bd_ = next(c for c in res.comparison if c["name"] == "baseline_debiased")
    m = next(c for c in res.comparison if c["name"] == sel)
    selection_bias = {
        "summary": (f"Там, где товар уже стоит, он продаётся в медиане {p['q'].median():.0f} шт/мес; "
                    f"в новых проверочных постановках — {oof['y'].median():.1f} шт/мес. Бейзлайн, обученный на стоящих "
                    f"точках, завышает прогноз в {b['pred_actual']:.2f} раза по сумме. Единый понижающий коэффициент "
                    f"снижает ошибку с {b['logmae']:.3f} до {bd_['logmae']:.3f}; модель, обученная на настоящих новых "
                    f"постановках (val + бэктест), — до {m['logmae']:.3f}."),
        "stocked_median_q": round(float(p["q"].median()), 2),
        "val_median_actual": round(float(oof["y"].median()), 2),
        "intro_median_m23": round(float(h.intro["y23"].median()), 2),
        "baseline_pred_actual": b["pred_actual"], "baseline_debiased_logmae": bd_["logmae"],
        "baseline_logmae": b["logmae"], "model_logmae": m["logmae"], "model_pred_actual": m["pred_actual"],
        "by_group": sb_group,
    }

    by_sku = []
    for s, d in oof.groupby("sku_id"):
        sm, sb = score(d[f"pred_{sel}"], d["y"]), score(d["pred_baseline"], d["y"])
        by_sku.append({"sku_id": str(s), "n": sm["n"], "logmae": sm["logmae"], "wape": sm["wape"],
                       "bias": sm["pred_actual"], "within30": sm["within30"], "baseline_logmae": sb["logmae"]})

    imp = res.importance.copy()
    imp["label"] = imp["feature"].map(FEATURE_LABELS).fillna(imp["feature"])
    succ_rate = float(oof["success"].mean())
    notes = [
        f"Итоговая модель: {m['label']}. LogMAE {m['logmae']:.3f} (ошибка в {m['ratio_x']:.2f} раза) против {b['logmae']:.3f} у бейзлайна.",
        "Лучше всего прогнозируются импульсные товары и снеки; хуже всего — корма для животных: в 68% проверочных пар точка не берёт корма регулярно (в 37% — ни разу), и в истории нет сигнала, есть ли рядом владельцы животных.",
        "Похожесть точек (KNN) сама по себе слабее, чем простое правило «тип точки × масштаб точки»: профиль закупок отражает выбор ТП, а не только спрос.",
        "Модель систематически занижает очень большие отгрузки и завышает очень маленькие (регрессия к среднему): для пар с фактом < 2,5 шт/мес прогноз завышен.",
        f"Только {succ_rate:.0%} проверочных постановок набрали бы отгрузки на минимальную партию за 2 месяца — поэтому рекомендации отбираются по ожидаемой пользе с учётом штрафа, а не по прогнозу штук.",
        "Сети (ключевые клиенты) — всего 18 проверочных пар: метрики по ним статистически ненадёжны.",
    ]
    return {
        "selected": sel,
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "models": res.comparison,
        "by_group": bd("group"),
        "by_type": bd("type"),
        "by_outlet_age": bd("segment_age"),
        "by_group_history": bd("group_hist"),
        "by_sku": by_sku,
        "largest_errors": errs,
        "selection_bias": selection_bias,
        "segmentation": {"k_comparison": k_cmp, "chosen_k": best_k, "type_categories_s2_logmae": s2_type,
                         "stability": stability,
                         "method": "Категории = интервалы потенциала товара в точке (факт для стоящих пар, прогноз для остальных); границы — квантили прогноза по точкам, где товара нет. Сети — отдельная категория KA."},
        "feature_importance": imp.head(20).to_dict("records"),
        "data_quality": crep.to_dict(),
        "p_pack_calibration": res.p_calibration,
        "p_pack_brier": round(res.brier, 4), "p_pack_brier_constant": round(res.brier_const, 4),
        "val_success_share": round(succ_rate, 3),
        "utility_backtest": util,
        "stale_rule_validation": stale_val,
        "notes": notes,
        "cv": "5-fold GroupKFold по точкам на val_pairs (2000 пар); все метрики — out-of-fold.",
    }


def write_artifacts(art: Path, raw, clean, h, grid, plan, cat_desc, res, item_sim, crep):
    skus = raw.skus.copy()
    reps = raw.reps.copy()
    o = h.outlets.copy()
    o["rep_name"] = o["rep_id"].map(reps.set_index("rep_id")["rep_name"])
    o["supervisor_id"] = o["rep_id"].map(reps.set_index("rep_id")["supervisor_id"])
    top_group = (clean.merge(skus[["sku_id", "group"]], on="sku_id").groupby(["outlet_id", "group"])["amount_kzt"]
                 .sum().reset_index().sort_values("amount_kzt").groupby("outlet_id").tail(1).set_index("outlet_id")["group"])
    o["top_group"] = o["outlet_id"].map(top_group)
    newp = plan[plan["action"] == "new"]
    elig = grid[(grid["eligible"]) & (grid["risk"] != "high")] if "eligible" in grid else grid.iloc[0:0]
    o["n_opportunities"] = o["outlet_id"].map(elig.groupby("outlet_id", observed=True).size()).fillna(0).astype(int)
    top5 = (grid[grid["eligible"]].sort_values("ev_kzt", ascending=False).groupby("outlet_id", observed=True).head(5))
    o["potential_amount"] = o["outlet_id"].map(
        (top5["pred_units"] * top5["price_kzt"]).groupby(top5["outlet_id"].astype(str)).sum()).fillna(0.0)
    o["n_dns"] = o["outlet_id"].map(plan[plan["action"] == "do_not_sell"].groupby("outlet_id").size()).fillna(0).astype(int)
    o["n_new_recs"] = o["outlet_id"].map(newp.groupby("outlet_id").size()).fillna(0).astype(int)
    o["opened_at"] = o["opened_at"].dt.strftime("%Y-%m-%d")
    o["first_shipment"] = o["first_shipment"].dt.strftime("%Y-%m-%d")
    o.to_parquet(art / "outlets.parquet", index=False)

    # monthly tables
    c = clean.merge(skus[["sku_id", "group", "weight_kg"]], on="sku_id")
    c["kg"] = c["units"] * c["weight_kg"]
    mo = c.groupby(["outlet_id", "month"]).agg(units=("units", "sum"), amount_kzt=("amount_kzt", "sum"), kg=("kg", "sum")).reset_index()
    mo.to_parquet(art / "monthly_outlet.parquet", index=False)
    mog = c.groupby(["outlet_id", "month", "group"]).agg(units=("units", "sum"), amount_kzt=("amount_kzt", "sum")).reset_index()
    mog.to_parquet(art / "monthly_outlet_group.parquet", index=False)
    ms = c.groupby(["sku_id", "month"]).agg(units=("units", "sum"), amount_kzt=("amount_kzt", "sum"),
                                            n_outlets=("outlet_id", "nunique")).reset_index()
    ms.to_parquet(art / "monthly_sku.parquet", index=False)
    mt = c.groupby("month").agg(units=("units", "sum"), amount_kzt=("amount_kzt", "sum"), kg=("kg", "sum"),
                                active_outlets=("outlet_id", "nunique")).reset_index()
    mt.to_parquet(art / "monthly_total.parquet", index=False)
    mg = c.groupby(["month", "group"]).agg(units=("units", "sum"), amount_kzt=("amount_kzt", "sum")).reset_index()
    mg.to_parquet(art / "monthly_group.parquet", index=False)

    # pairs (whole grid)
    keep = ["outlet_id", "sku_id", "stocked", "n_ship", "q_hist", "pred_units", "pred_low", "pred_high", "pred_log",
            "p_pack", "ev_kzt", "risk", "category", "potential", "eligible", "is_val", "val_actual", "baseline_pred",
            "skut_lq", "skut_pen", "oe", "n_group_stocked", "gshare_own", "knn_lq", "knn_rate", "intro_t_lq",
            "intro_t_fail", "months_active", "is_new", "type", "group", "rep_id", "price_kzt", "min_pack", "weight_kg"]
    keep += [c for c in grid.columns if c.startswith("k_")]
    g = grid[keep].copy()
    for col in ["outlet_id", "sku_id", "type", "group", "rep_id"]:
        g[col] = g[col].astype(str)
    g.to_parquet(art / "pairs.parquet", index=False)

    pairs_hist = h.pairs.copy()
    pairs_hist["first"] = pairs_hist["first"].dt.strftime("%Y-%m-%d")
    pairs_hist["last"] = pairs_hist["last"].dt.strftime("%Y-%m-%d")
    pairs_hist.to_parquet(art / "pairs_history.parquet", index=False)

    plan.to_parquet(art / "plan.parquet", index=False)
    cat_desc.to_parquet(art / "categories_meta.parquet", index=False)
    similar_outlets(h).to_parquet(art / "similar_outlets.parquet", index=False)
    related_products(h).to_parquet(art / "related_products.parquet", index=False)
    skus.to_parquet(art / "skus.parquet", index=False)
    reps.to_parquet(art / "reps.parquet", index=False)
    if item_sim is not None:
        item_sim.to_parquet(art / "item_similarity.parquet")
    write_json(art / "meta.json", {
        "product_name": "RETAIL DNA",
        "history_start": str(clean["date"].min().date()), "history_end": str(clean["date"].max().date()),
        "forecast_period": "Январь–Февраль 2027", "placement_month": "Декабрь 2026",
        "counts": {"outlets": len(raw.outlets), "skus": len(skus), "reps": len(reps),
                   "supervisors": int(reps["supervisor_id"].nunique()),
                   "shipment_rows_raw": len(raw.ship), "shipment_rows_clean": len(clean)},
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "residual_quantiles": {k: np.quantile(v, [0.1, 0.5, 0.9]).tolist() for k, v in res.residuals.items()},
    })


def write_submission(sub: Path, raw, grid, plan, report, cat_desc, best_k, stale_val):
    cats = grid[["outlet_id", "sku_id", "category"]].copy()
    cats["outlet_id"] = cats["outlet_id"].astype(str)
    cats["sku_id"] = cats["sku_id"].astype(str)
    cats.sort_values(["outlet_id", "sku_id"]).to_csv(sub / "categories.csv", index=False)

    t = raw.test.merge(grid[["outlet_id", "sku_id", "pred_units"]].astype({"outlet_id": str, "sku_id": str}),
                       on=["outlet_id", "sku_id"], how="left")
    t["units_per_month"] = t["pred_units"].fillna(0).clip(lower=0).round(2)
    t[["outlet_id", "sku_id", "units_per_month"]].to_csv(sub / "forecast.csv", index=False)

    pl = plan.copy()
    pl["action_out"] = pl["action"].replace({"verify": "current"})
    out = pl[["rep_id", "outlet_id", "sku_id", "action_out", "units", "amount_kzt", "kg", "reason"]].rename(
        columns={"action_out": "action"})
    order = {"new": 0, "current": 1, "do_not_sell": 2}
    out = out.assign(o=out["action"].map(order)).sort_values(["rep_id", "o", "amount_kzt"], ascending=[True, True, False]).drop(columns="o")
    out.to_csv(sub / "plan.csv", index=False)

    from ml.evaluation.method_md import render_method
    (sub / "method.md").write_text(render_method(report, cat_desc, best_k, plan, stale_val, raw), encoding="utf-8")
