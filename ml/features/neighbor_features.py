"""Peer-demand features (v1.2 experiment, used in production since v1.3 for new outlets — docs/EXPERIMENTS.md §6–7).

Peer-demand features: how outlets similar by district, format and scale buy a product group / SKU.

Motivation (docs/EXPERIMENTS.md, v1.2): for pairs where the outlet has never carried the product group
(2/3 of pet-food validation pairs) the outlet's own history carries no group signal. Peers do:
outlets of the same type in the same district, and outlets of the same type and size.

All values come from the History object (shipments up to the cutoff) only — never from labels — and
every peer aggregate is leave-one-out (the outlet itself is excluded) and shrunk to the type-level
value, so small peer groups do not produce extreme numbers. Built per cutoff, the same function gives
leakage-safe features for backtest rows.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from ml.features.history import History

SHRINK = 5.0   # pseudo-outlets pulling a peer mean to its prior

NEIGHBOR_FEATURES = [
    "nb_dt_gpen", "nb_dt_glq", "nb_ts_gpen", "nb_ts_glq", "nb_d_glq",
    "own_glq", "own_vs_dt_glq", "nb_dt_spen", "nb_dt_slq", "nb_ts_slq",
]
NEIGHBOR_LABELS = {
    "nb_dt_gpen": "Доля точек того же типа в районе, берущих группу товара",
    "nb_dt_glq": "Спрос на группу у точек того же типа в районе",
    "nb_ts_gpen": "Доля похожих по типу и площади точек, берущих группу",
    "nb_ts_glq": "Спрос на группу у похожих по типу и площади точек",
    "nb_d_glq": "Спрос на группу у всех точек района",
    "own_glq": "Спрос точки на группу товара",
    "own_vs_dt_glq": "Спрос точки на группу относительно соседей",
    "nb_dt_spen": "Доля точек того же типа в районе, берущих товар",
    "nb_dt_slq": "Спрос на товар у точек того же типа в районе",
    "nb_ts_slq": "Спрос на товар у похожих по типу и площади точек",
}


def _loo_mean(values: pd.DataFrame, key: pd.Series, prior: pd.DataFrame, a: float = SHRINK) -> pd.DataFrame:
    """Leave-one-out mean of each column over outlets sharing ``key``, shrunk to ``prior``.

    values: outlets x columns (index = outlet_id); key: outlet_id -> peer-group label;
    prior: outlets x columns, the value each outlet's estimate is shrunk toward.
    """
    s = values.groupby(key).transform("sum")
    n = key.map(key.value_counts()).to_numpy()[:, None]
    loo_sum = s.to_numpy() - values.to_numpy()
    loo_n = n - 1
    out = (loo_sum + a * prior.to_numpy()) / (loo_n + a)
    return pd.DataFrame(out, index=values.index, columns=values.columns)


def neighbor_features(h: History) -> pd.DataFrame:
    """Return outlet_id, sku_id + NEIGHBOR_FEATURES for every outlet x SKU pair."""
    o = h.outlets.set_index("outlet_id").copy()
    o["area_m2"] = o["area_m2"].fillna(o.groupby("type")["area_m2"].transform("median")).fillna(o["area_m2"].median())
    act = o["months_active"].astype(float)
    pool = o[act > 0].copy()                 # outlets with history are the only possible peers
    pool["scale"] = np.minimum((pool.groupby("type")["area_m2"].rank(pct=True, method="first") * 3).astype(int), 2)
    pool["k_dt"] = pool["district"].astype(str) + "|" + pool["type"].astype(str)
    pool["k_ts"] = pool["type"].astype(str) + "|" + pool["scale"].astype(str)

    c = h.clean.merge(h.skus[["sku_id", "group"]], on="sku_id")
    c = c[c["outlet_id"].isin(pool.index)]
    months = act.reindex(pool.index)

    # outlet x group: log units per active month, and carries-the-group flag
    gu = c.groupby(["outlet_id", "group"])["units"].sum().clip(lower=0).unstack(fill_value=0.0)
    gu = gu.reindex(index=pool.index, columns=sorted(h.skus["group"].unique()), fill_value=0.0)
    glq = np.log1p(gu.div(months, axis=0))
    gpen = (gu > 0).astype(float)

    # outlet x SKU: same, SKU level
    su = c.groupby(["outlet_id", "sku_id"])["units"].sum().clip(lower=0).unstack(fill_value=0.0)
    su = su.reindex(index=pool.index, columns=h.skus["sku_id"].tolist(), fill_value=0.0)
    slq = np.log1p(su.div(months, axis=0))
    spen = (su > 0).astype(float)

    def type_prior(df: pd.DataFrame) -> pd.DataFrame:
        return df.groupby(pool["type"]).transform("mean")

    glob = lambda df: pd.DataFrame(np.broadcast_to(df.mean().to_numpy(), df.shape), index=df.index, columns=df.columns)

    feats_g = {
        "nb_dt_gpen": _loo_mean(gpen, pool["k_dt"], type_prior(gpen)),
        "nb_dt_glq": _loo_mean(glq, pool["k_dt"], type_prior(glq)),
        "nb_ts_gpen": _loo_mean(gpen, pool["k_ts"], type_prior(gpen)),
        "nb_ts_glq": _loo_mean(glq, pool["k_ts"], type_prior(glq)),
        "nb_d_glq": _loo_mean(glq, pool["district"].astype(str), glob(glq)),
        "own_glq": glq,
    }
    feats_g["own_vs_dt_glq"] = glq - feats_g["nb_dt_glq"]
    feats_s = {
        "nb_dt_spen": _loo_mean(spen, pool["k_dt"], type_prior(spen)),
        "nb_dt_slq": _loo_mean(slq, pool["k_dt"], type_prior(slq)),
        "nb_ts_slq": _loo_mean(slq, pool["k_ts"], type_prior(slq)),
    }

    # outlets without history (no peers of their own) still get peer values: they join their
    # district x type / type x scale cell as an outsider (plain mean of the cell, shrunk the same way)
    nohist = o[~o.index.isin(pool.index)].copy()
    if len(nohist):
        allo = o.copy()
        area_cuts = pool.groupby("type")["area_m2"].quantile([1 / 3, 2 / 3]).unstack()
        def scale_of(r):
            q = area_cuts.loc[r["type"]] if r["type"] in area_cuts.index else None
            if q is None:
                return 0
            return int(r["area_m2"] > q.iloc[0]) + int(r["area_m2"] > q.iloc[1])
        nohist["scale"] = nohist.apply(scale_of, axis=1)
        nohist["k_dt"] = nohist["district"].astype(str) + "|" + nohist["type"].astype(str)
        nohist["k_ts"] = nohist["type"].astype(str) + "|" + nohist["scale"].astype(str)

        def outsider(df: pd.DataFrame, key: str, prior_by: str | None) -> pd.DataFrame:
            cell_sum = df.groupby(pool[key]).sum()
            cell_n = pool[key].value_counts()
            prior = df.groupby(pool[prior_by]).mean() if prior_by else None
            rows = []
            for oid, r in nohist.iterrows():
                pr = (prior.loc[r[prior_by]] if prior is not None and r[prior_by] in prior.index
                      else df.mean())
                if r[key] in cell_sum.index:
                    rows.append((cell_sum.loc[r[key]] + SHRINK * pr) / (cell_n[r[key]] + SHRINK))
                else:
                    rows.append(pr)
            return pd.DataFrame(rows, index=nohist.index, columns=df.columns)

        nohist["district_key"] = nohist["district"].astype(str)
        pool["district_key"] = pool["district"].astype(str)
        add_g = {
            "nb_dt_gpen": outsider(gpen, "k_dt", "type"), "nb_dt_glq": outsider(glq, "k_dt", "type"),
            "nb_ts_gpen": outsider(gpen, "k_ts", "type"), "nb_ts_glq": outsider(glq, "k_ts", "type"),
            "nb_d_glq": outsider(glq, "district_key", None),
            "own_glq": pd.DataFrame(np.nan, index=nohist.index, columns=glq.columns),
        }
        add_g["own_vs_dt_glq"] = add_g["own_glq"] - add_g["nb_dt_glq"]
        add_s = {"nb_dt_spen": outsider(spen, "k_dt", "type"), "nb_dt_slq": outsider(slq, "k_dt", "type"),
                 "nb_ts_slq": outsider(slq, "k_ts", "type")}
        feats_g = {k: pd.concat([v, add_g[k]]) for k, v in feats_g.items()}
        feats_s = {k: pd.concat([v, add_s[k]]) for k, v in feats_s.items()}

    def long(d: dict, col: str) -> pd.DataFrame:
        parts = [df.rename_axis(index="outlet_id", columns=col).stack().rename(name) for name, df in d.items()]
        return pd.concat(parts, axis=1).reset_index()

    lg = long(feats_g, "group")
    ls = long(feats_s, "sku_id")
    grid = pd.MultiIndex.from_product([o.index, h.skus["sku_id"]], names=["outlet_id", "sku_id"]).to_frame(index=False)
    grid = grid.merge(h.skus[["sku_id", "group"]], on="sku_id")
    grid = grid.merge(lg, on=["outlet_id", "group"], how="left").merge(ls, on=["outlet_id", "sku_id"], how="left")
    return grid[["outlet_id", "sku_id"] + NEIGHBOR_FEATURES]
