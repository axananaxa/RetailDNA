"""Per-product outlet categories.

Each outlet gets a category for EVERY product (so one outlet can be "A" for
energy drinks and "E" for chocolate):

* ``KA`` — key accounts (chains): their own scale, never mixed with single outlets.
* ``A``…``F`` — bins of the outlet's *product-specific potential* (units/month):
  - for pairs already stocked (>=2 shipments, >=2 months): observed monthly rate;
  - otherwise: the forecast of the selected model (new-placement potential).
  Cut points are quantiles of the forecast among not-yet-stocked outlets of the
  product, so categories split the population a rep actually chooses from.

The number of categories k is chosen by validation (S2 proxy: predict each
val pair with the median actual of its category, leave-one-out).
"""
from __future__ import annotations

import numpy as np
import pandas as pd

LETTERS = "ABCDEF"
LABELS = {
    3: ["Высокий потенциал", "Средний потенциал", "Низкий потенциал"],
    4: ["Высокий потенциал", "Выше среднего", "Ниже среднего", "Низкий потенциал"],
    5: ["Очень высокий", "Высокий", "Средний", "Низкий", "Минимальный"],
    6: ["Очень высокий", "Высокий", "Выше среднего", "Ниже среднего", "Низкий", "Минимальный"],
}


def potential_estimate(grid: pd.DataFrame) -> pd.Series:
    obs = grid["q_hist"].where((grid["n_ship"].fillna(0) >= 2) & (grid["months_active"] >= 2))
    return obs.fillna(grid["pred_units"])


def thresholds(grid: pd.DataFrame, pot_col: str, k: int) -> dict:
    """Per-SKU descending cut points (k-1 values) from unstocked, non-KA pairs."""
    th = {}
    base = grid[(~grid["stocked"]) & (grid["is_key_account"] == 0)]
    qs = np.linspace(0, 1, k + 1)[1:-1]
    for sku, d in base.groupby("sku_id", observed=True):
        th[str(sku)] = np.quantile(np.log1p(d[pot_col]), qs)
    return th


def assign(grid: pd.DataFrame, pot: pd.Series, th: dict, k: int) -> np.ndarray:
    lp = np.log1p(pot.to_numpy())
    sku = grid["sku_id"].astype(str).to_numpy()
    out = np.empty(len(grid), dtype=object)
    for s in np.unique(sku):
        m = sku == s
        bins = np.searchsorted(th[s], lp[m], side="right")  # 0..k-1 ascending
        out[m] = np.array(list(LETTERS[:k]))[k - 1 - bins]
    out[(grid["is_key_account"] == 1).to_numpy()] = "KA"
    return out


def s2_proxy_large(grid: pd.DataFrame, grid_cat: np.ndarray, val_df: pd.DataFrame, cat_col: str,
                   pot_col: str = "potential") -> float:
    """S2 proxy closer to the official rule (v1.5, experiment E18).

    The jury predicts a pair by the median TRUE potential of its whole category (hundreds of pairs, no sampling noise).
    Here: median of the potential estimate over all non-validation grid pairs of the same SKU × category, a per-SKU
    scale shift aligned to val actuals leave-one-out, scored as LogMAE against the val actuals (OOF potentials for val).
    The leave-one-out SKU×category proxy above uses ~50/k val pairs per cell and therefore penalises larger k by
    estimation noise (E18: it picks k = 5 while both low-noise proxies pick k = 6, Δ −0.009, CI excludes 0).
    """
    keys = set(zip(val_df["outlet_id"].astype(str), val_df["sku_id"].astype(str)))
    not_val = np.array([(o, s_) not in keys for o, s_ in zip(grid["outlet_id"].astype(str), grid["sku_id"].astype(str))])
    lp = np.log1p(grid[pot_col].to_numpy())
    med = (pd.DataFrame({"sku": grid["sku_id"].astype(str).to_numpy()[not_val], "cat": grid_cat[not_val], "lp": lp[not_val]})
           .groupby(["sku", "cat"])["lp"].median().to_dict())
    ly = np.log1p(val_df["y"].to_numpy())
    sku = val_df["sku_id"].astype(str).to_numpy()
    m = np.array([med.get((s_, c), np.nan) for s_, c in zip(sku, val_df[cat_col].astype(str))])
    m = np.where(np.isnan(m), np.nanmedian(m), m)
    resid = ly - m
    adj = np.zeros(len(val_df))
    for s_ in np.unique(sku):
        idx = np.where(sku == s_)[0]
        for i in idx:
            o = idx[idx != i]
            adj[i] = np.median(resid[o]) if len(o) else 0.0
    return float(np.abs(m + adj - ly).mean())


def s2_proxy(val_df: pd.DataFrame, cat_col: str) -> float:
    """Leave-one-out category-median prediction of val actuals (log MAE)."""
    ly = np.log1p(val_df["y"].to_numpy())
    errs = np.zeros(len(val_df))
    keys = val_df["sku_id"].astype(str) + "|" + val_df[cat_col].astype(str)
    gkeys = val_df["group"].astype(str) + "|" + val_df[cat_col].astype(str)
    by_key = {k: np.where(keys.to_numpy() == k)[0] for k in keys.unique()}
    by_g = {k: np.where(gkeys.to_numpy() == k)[0] for k in gkeys.unique()}
    kk, gg = keys.to_numpy(), gkeys.to_numpy()
    for i in range(len(val_df)):
        idx = by_key[kk[i]]
        idx = idx[idx != i]
        if len(idx) < 3:
            idx = by_g[gg[i]]
            idx = idx[idx != i]
        pred = np.median(ly[idx]) if len(idx) else np.median(ly)
        errs[i] = abs(pred - ly[i])
    return float(errs.mean())


def describe(grid: pd.DataFrame, cat_col: str, pot_col: str, k: int, outlets: pd.DataFrame,
             skus: pd.DataFrame) -> pd.DataFrame:
    rows = []
    o = outlets.set_index("outlet_id")
    names = skus.set_index("sku_id")["name"]
    for (sku, code), d in grid.groupby(["sku_id", cat_col], observed=True):
        sku = str(sku)
        pot = d[pot_col]
        types = d["type"].astype(str).value_counts(normalize=True)
        t1 = types.index[0]
        t2 = types.index[1] if len(types) > 1 else None
        city = (d["locality"].astype(str) == "город").mean()
        stocked = d["stocked"].mean()
        med = float(pot.median())
        ex = d.iloc[(pot - med).abs().argsort().iloc[0]]["outlet_id"]
        if code == "KA":
            label = "Ключевые клиенты (сети)"
            desc = (f"Сети — своя шкала: ~{med:.0f} шт/мес в медиане, сравнивать с одиночными точками нельзя. "
                    f"Товар уже стоит в {stocked:.0%} сетей.")
        else:
            label = LABELS[k][LETTERS.index(code)]
            types_txt = f"{t1} ({types.iloc[0]:.0%})" + (f", {t2} ({types.iloc[1]:.0%})" if t2 else "")
            desc = (f"{label}: обычно {pot.quantile(0.25):.0f}–{pot.quantile(0.75):.0f} шт/мес "
                    f"(медиана {med:.1f}). Чаще всего {types_txt}; {city:.0%} в городе; "
                    f"товар уже стоит в {stocked:.0%} точек категории.")
        rows.append({
            "sku_id": sku, "sku_name": names.get(sku, sku), "code": code, "label": label, "description": desc,
            "n_outlets": int(len(d)), "median_potential": round(med, 2),
            "p25": round(float(pot.quantile(0.25)), 2), "p75": round(float(pot.quantile(0.75)), 2),
            "min": round(float(pot.min()), 2), "max": round(float(pot.max()), 2),
            "share_stocked": round(float(stocked), 3), "share_city": round(float(city), 3),
            "top_type": t1, "example_outlet": str(ex),
            "median_area": float(o.loc[d["outlet_id"], "area_m2"].median()) if len(d) else None,
        })
    order = {c: i for i, c in enumerate(list(LETTERS) + ["KA"])}
    df = pd.DataFrame(rows)
    df["ord"] = df["code"].map(order)
    return df.sort_values(["sku_id", "ord"]).drop(columns="ord").reset_index(drop=True)
