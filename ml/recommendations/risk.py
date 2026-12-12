"""Risk of a placement = probability of NOT selling one minimum pack in 2 months.

We use the empirical out-of-fold residual distribution of the forecaster
(per product group, log space): y_i = expm1(pred_log + r_i). From these
scenarios we compute
  * p_pack  = P(2 * y >= min_pack)              — validated OOF (see calibration)
  * low/high = 10% / 90% quantiles of y
  * expected_value = E[ price*y if success else -price*min_pack ]
which mirrors the official utility of a ``new`` row (sales in KZT, minus the
cost of the minimum pack for a failed placement).
"""
from __future__ import annotations

import numpy as np
import pandas as pd

P_LOW_RISK = 0.70
P_HIGH_RISK = 0.45


def risk_level(p: np.ndarray) -> np.ndarray:
    return np.where(p >= P_LOW_RISK, "low", np.where(p >= P_HIGH_RISK, "medium", "high"))


def score_pairs(grid: pd.DataFrame, residuals: dict) -> pd.DataFrame:
    g = grid
    p_pack = np.zeros(len(g))
    low = np.zeros(len(g))
    high = np.zeros(len(g))
    ev = np.zeros(len(g))
    grp = g["group"].astype(str).to_numpy()
    lp = g["pred_log"].to_numpy()
    mp = g["min_pack"].to_numpy(float)
    price = g["price_kzt"].to_numpy(float)
    for gname in np.unique(grp):
        idx = np.where(grp == gname)[0]
        r = residuals.get(gname, residuals["__all__"])
        r = np.sort(r)
        for chunk in np.array_split(idx, max(1, len(idx) // 5000)):
            Y = np.expm1(lp[chunk, None] + r[None, :]).clip(0)
            succ = 2 * Y >= mp[chunk, None]
            p_pack[chunk] = succ.mean(axis=1)
            low[chunk] = np.quantile(Y, 0.1, axis=1)
            high[chunk] = np.quantile(Y, 0.9, axis=1)
            gain = np.where(succ, Y * price[chunk, None], -mp[chunk, None] * price[chunk, None])
            ev[chunk] = gain.mean(axis=1)
    out = pd.DataFrame({"p_pack": p_pack, "pred_low": low, "pred_high": high, "ev_kzt": ev}, index=g.index)
    out["risk"] = risk_level(p_pack)
    return out
