"""Official metrics (same formulas as starter.ipynb self_check)."""
from __future__ import annotations

import numpy as np
import pandas as pd


def score(pred, y) -> dict:
    y = np.asarray(y, float)
    pred = np.clip(np.asarray(pred, float), 0, None)
    le = float(np.mean(np.abs(np.log1p(pred) - np.log1p(y))))
    m = y > 0
    return {
        "logmae": round(le, 4),
        "ratio_x": round(float(np.exp(le)), 3),
        "wape": round(float(np.abs(pred - y).sum() / max(y.sum(), 1e-9)), 4),
        "within30": round(float((np.abs(pred[m] - y[m]) <= 0.3 * y[m]).mean()) if m.any() else 0.0, 4),
        "pred_actual": round(float(pred.sum() / max(y.sum(), 1e-9)), 3),
        "n": int(len(y)),
    }


def breakdown(df: pd.DataFrame, key: str, pred_cols: dict[str, str], y_col: str = "y") -> list[dict]:
    out = []
    for k, d in df.groupby(key, observed=True):
        row = {key: str(k), "n": int(len(d))}
        for name, col in pred_cols.items():
            s = score(d[col], d[y_col])
            s.pop("n")
            row[name] = s
        out.append(row)
    return out
