"""Feature matrix for every outlet x SKU pair (3000 x 40 grid).

All features come from the History object (shipments up to the cutoff), never
from validation labels, so they can be used for validation pairs, test pairs
and any recommendation candidate alike.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from ml.features.history import History
from ml.features.neighbor_features import NEIGHBOR_FEATURES, NEIGHBOR_LABELS, neighbor_features

CAT_FEATURES = ["type", "locality", "district", "sku_id", "group"]

FEATURE_LABELS = {
    "skut_lq": "Отгрузки товара в точках того же типа (где он уже стоит)",
    "sku_lq": "Средние отгрузки товара там, где он стоит",
    "skut_pen": "Доля точек того же типа, где товар уже стоит",
    "sku_pen": "Охват товара по всем точкам",
    "oe": "Масштаб точки относительно похожих (по всем товарам)",
    "oe_group": "Масштаб точки в группе товара",
    "n_group_stocked": "Сколько товаров этой группы точка уже берёт",
    "naive": "Простая оценка: тип точки × масштаб точки",
    "intro_t_lq": "Как шли прошлые новые постановки товара в точки этого типа",
    "intro_lq": "Как шли прошлые новые постановки товара в целом",
    "intro_t_fail": "Доля прошлых постановок без повторной партии (тип точки)",
    "knn_lq": "Отгрузки товара у похожих точек",
    "knn_rate": "Доля похожих точек, где товар стоит",
    "mf": "Матричная факторизация (скрытые вкусы точки)",
    "log_amount_month": "Оборот точки в месяц",
    "log_units_month": "Штук в месяц по точке",
    "n_skus": "Ширина ассортимента точки",
    "months_active": "Сколько месяцев у точки есть история",
    "area_m2": "Площадь",
    "checkouts": "Число касс",
    "is_key_account": "Ключевой клиент (сеть)",
    "is_new": "Недавно открытая точка",
    "price_kzt": "Цена товара",
    "min_pack": "Минимальная партия",
    "price_ratio": "Уровень скидки точки",
    "order_interval_days": "Ритм заказов точки",
    "gshare_own": "Доля группы товара в обороте точки",
    "type": "Тип точки", "locality": "Тип местности", "district": "Район",
    "sku_id": "Товар", "group": "Группа товара",
}


def _soft_impute(M: np.ndarray, mask: np.ndarray, rank: int = 6, n_iter: int = 60, seed: int = 42) -> np.ndarray:
    """Low-rank completion of a partially observed matrix (row/col centred)."""
    obs = np.where(mask, M, np.nan)
    col_mean = np.nanmean(obs, axis=0)
    col_mean = np.where(np.isnan(col_mean), np.nanmean(obs), col_mean)
    X = np.where(mask, M, col_mean[None, :])
    Z = X.copy()
    for _ in range(n_iter):
        U, s, Vt = np.linalg.svd(Z, full_matrices=False)
        L = (U[:, :rank] * s[:rank]) @ Vt[:rank]
        Z = np.where(mask, M, L)
    return L


def build_grid_features(h: History, knn_k: int = 30, mf_rank: int = 6) -> pd.DataFrame:
    o = h.outlets.set_index("outlet_id")
    skus = h.skus.set_index("sku_id")
    outlet_ids = o.index.to_numpy()
    sku_ids = skus.index.to_numpy()
    grid = pd.MultiIndex.from_product([outlet_ids, sku_ids], names=["outlet_id", "sku_id"]).to_frame(index=False)

    p = h.pairs
    stocked = p[p["n_ship"] >= 2].copy()
    stocked = stocked.merge(o[["type", "locality"]], left_on="outlet_id", right_index=True)

    # ---- SKU x type and SKU-level stocked stats --------------------------
    type_n = o.groupby("type").size()
    skut = stocked.groupby(["sku_id", "type"]).agg(skut_lq=("lq", "mean"), skut_cnt=("lq", "size")).reset_index()
    skut["skut_pen"] = skut["skut_cnt"] / skut["type"].map(type_n)
    sku_lq = stocked.groupby("sku_id")["lq"].mean().rename("sku_lq")
    sku_pen = (stocked.groupby("sku_id").size() / len(o)).rename("sku_pen")
    skuloc = stocked.groupby(["sku_id", "locality"])["lq"].mean().rename("skuloc_lq").reset_index()

    # ---- outlet effect: residual vs SKU x type mean -----------------------
    st2 = stocked.merge(skut[["sku_id", "type", "skut_lq"]], on=["sku_id", "type"])
    st2["res"] = st2["lq"] - st2["skut_lq"]
    oe = st2.groupby("outlet_id")["res"].agg(["mean", "size"]).rename(columns={"mean": "oe", "size": "oe_n"})
    oeg = st2.groupby(["outlet_id", "group"])["res"].agg(["mean", "size"]).rename(
        columns={"mean": "oe_group", "size": "n_group_stocked"}).reset_index()

    # ---- in-history introductions (closest analogue of a new placement) ---
    it = h.intro.copy()
    it["ly"] = np.log1p(it["y23"])
    it["fail"] = (2 * it["y23"] < it["min_pack"]).astype(float)
    intro_t = it.groupby(["sku_id", "type"]).agg(intro_t_lq=("ly", "mean"), intro_t_n=("ly", "size"),
                                                 intro_t_fail=("fail", "mean")).reset_index()
    intro_s = it.groupby("sku_id").agg(intro_lq=("ly", "mean"), intro_fail=("fail", "mean"))
    intro_g = it.groupby(["group", "type"]).agg(intro_gt_lq=("ly", "mean")).reset_index()

    # ---- outlet x SKU matrix of log rates ---------------------------------
    oi = {k: i for i, k in enumerate(outlet_ids)}
    si = {k: j for j, k in enumerate(sku_ids)}
    M = np.zeros((len(outlet_ids), len(sku_ids)))
    mask = np.zeros_like(M, dtype=bool)
    rr = stocked["outlet_id"].map(oi).to_numpy()
    cc = stocked["sku_id"].map(si).to_numpy()
    M[rr, cc] = stocked["lq"].to_numpy()
    mask[rr, cc] = True

    # KNN on purchasing profile (log rates, zeros where absent) + type one-hot
    prof = M.copy()
    norm = np.linalg.norm(prof, axis=1, keepdims=True)
    prof_n = np.divide(prof, norm, out=np.zeros_like(prof), where=norm > 0)
    S = prof_n @ prof_n.T
    same_type = (o["type"].to_numpy()[:, None] == o["type"].to_numpy()[None, :])
    S = S + 0.15 * same_type
    np.fill_diagonal(S, -np.inf)
    nn = np.argsort(-S, axis=1)[:, :knn_k]
    w = np.take_along_axis(S, nn, axis=1).clip(min=1e-3)
    nm = mask[nn]                     # (n, k, sku)
    nv = M[nn]
    wsum = (w[:, :, None] * nm).sum(axis=1)
    knn_lq = np.divide((w[:, :, None] * nv * nm).sum(axis=1), wsum, out=np.full_like(wsum, np.nan), where=wsum > 0)
    knn_rate = (w[:, :, None] * nm).sum(axis=1) / w.sum(axis=1, keepdims=True)

    L = _soft_impute(M, mask, rank=mf_rank)

    # item-based CF on residuals: how the outlet over/under-performs on SKUs
    # that co-vary with the target SKU across outlets
    R = np.full(M.shape, np.nan)
    R[rr, cc] = st2.set_index(["outlet_id", "sku_id"]).reindex(
        list(zip(stocked["outlet_id"], stocked["sku_id"])))["res"].to_numpy()
    Rz = np.nan_to_num(R)
    Mk = (~np.isnan(R)).astype(float)
    num = Rz.T @ Rz
    cnt = Mk.T @ Mk
    sq = (Rz ** 2).T @ Mk
    den = np.sqrt(sq * sq.T)
    C = np.divide(num, den, out=np.zeros_like(num), where=(den > 0) & (cnt >= 30))
    np.fill_diagonal(C, 0)
    Cp = C.clip(min=0)
    icf_num = Rz @ Cp            # (outlets, sku)
    icf_den = Mk @ Cp
    icf = np.divide(icf_num, icf_den, out=np.full_like(icf_num, np.nan), where=icf_den > 0.05)
    item_sim = pd.DataFrame(C, index=sku_ids, columns=sku_ids)

    grid["knn_lq"] = knn_lq[grid["outlet_id"].map(oi), grid["sku_id"].map(si)]
    grid["knn_rate"] = knn_rate[grid["outlet_id"].map(oi), grid["sku_id"].map(si)]
    grid["mf"] = L[grid["outlet_id"].map(oi), grid["sku_id"].map(si)]
    grid["icf_res"] = icf[grid["outlet_id"].map(oi), grid["sku_id"].map(si)]
    grid.attrs["item_sim"] = item_sim

    # district x group and locality x group residual effects
    st2o = st2.merge(o[["district"]], left_on="outlet_id", right_index=True)
    dg = st2o.groupby(["district", "group"])["res"].mean().rename("dist_group_res").reset_index()
    lg = st2o.groupby(["locality", "group"])["res"].mean().rename("loc_group_res").reset_index()

    # ---- assemble ----------------------------------------------------------
    ocols = ["type", "locality", "district", "area_m2", "checkouts", "is_key_account", "is_new",
             "months_active", "units_month", "amount_month", "n_skus", "price_ratio", "order_interval_days",
             "n_deliveries", "rep_id"] + [c for c in o.columns if c.startswith("gshare_")]
    grid = grid.merge(o[ocols], left_on="outlet_id", right_index=True)
    grid = grid.merge(skus[["group", "price_kzt", "weight_kg", "min_pack"]], left_on="sku_id", right_index=True)
    grid["gshare_own"] = 0.0
    for gname in skus["group"].unique():
        col = f"gshare_{gname}"
        if col in grid:
            sel = grid["group"] == gname
            grid.loc[sel, "gshare_own"] = grid.loc[sel, col]
    grid = grid.drop(columns=[c for c in grid.columns if c.startswith("gshare_") and c != "gshare_own"])
    grid["log_amount_month"] = np.log1p(grid["amount_month"])
    grid["log_units_month"] = np.log1p(grid["units_month"])
    grid["is_key_account"] = grid["is_key_account"].astype(int)
    grid["is_new"] = grid["is_new"].astype(int)

    grid = grid.merge(skut[["sku_id", "type", "skut_lq", "skut_pen"]], on=["sku_id", "type"], how="left")
    grid = grid.merge(sku_lq, left_on="sku_id", right_index=True, how="left")
    grid = grid.merge(sku_pen, left_on="sku_id", right_index=True, how="left")
    grid = grid.merge(skuloc, on=["sku_id", "locality"], how="left")
    grid = grid.merge(oe, left_on="outlet_id", right_index=True, how="left")
    grid = grid.merge(oeg, on=["outlet_id", "group"], how="left")
    grid = grid.merge(intro_t, on=["sku_id", "type"], how="left")
    grid = grid.merge(intro_s, left_on="sku_id", right_index=True, how="left")
    grid = grid.merge(intro_g, on=["group", "type"], how="left")
    grid = grid.merge(dg, on=["district", "group"], how="left")
    grid = grid.merge(lg, on=["locality", "group"], how="left")
    grid["skut_lq"] = grid["skut_lq"].fillna(grid["sku_lq"])
    grid["skut_pen"] = grid["skut_pen"].fillna(0.0)
    grid["n_group_stocked"] = grid["n_group_stocked"].fillna(0)
    grid["oe_n"] = grid["oe_n"].fillna(0)
    grid["naive"] = grid["skut_lq"] + grid["oe"].fillna(0.0)
    grid["intro_t_lq"] = grid["intro_t_lq"].fillna(grid["intro_gt_lq"]).fillna(grid["intro_lq"])
    grid["intro_t_fail"] = grid["intro_t_fail"].fillna(grid["intro_fail"])
    # stocked flag (any non-return shipment in history)
    stk = p[["outlet_id", "sku_id", "n_ship", "q"]].rename(columns={"q": "q_hist"})
    grid = grid.merge(stk, on=["outlet_id", "sku_id"], how="left")
    grid["stocked"] = grid["n_ship"].fillna(0) > 0
    # peer demand (district x type, type x area): used by the new-outlet model (v1.3)
    grid = grid.merge(neighbor_features(h), on=["outlet_id", "sku_id"], how="left")
    for c in ["type", "locality", "district", "sku_id", "group"]:
        grid[c] = grid[c].astype("category")
    return grid


NUM_FEATURES = [
    "skut_lq", "sku_lq", "skut_pen", "sku_pen", "skuloc_lq", "oe", "oe_n", "oe_group", "n_group_stocked",
    "naive", "intro_t_lq", "intro_lq", "intro_t_fail", "knn_lq", "knn_rate", "mf",
    "log_amount_month", "log_units_month", "n_skus", "months_active", "area_m2", "checkouts",
    "is_key_account", "is_new", "price_kzt", "min_pack", "price_ratio", "order_interval_days", "gshare_own",
    "icf_res", "dist_group_res", "loc_group_res",
]
FEATURE_LABELS.update({
    "icf_res": "Как точка берёт связанные товары (выше/ниже нормы)",
    "dist_group_res": "Спрос на группу товара в районе",
    "loc_group_res": "Спрос на группу товара в типе местности",
    "oe_n": "Число товаров в истории точки",
    "skuloc_lq": "Отгрузки товара в этом типе местности",
})
FEATURE_LABELS.update(NEIGHBOR_LABELS)
