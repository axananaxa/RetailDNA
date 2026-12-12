"""Central configuration for the RETAIL DNA ML pipeline.

The data directory is configured in ONE place: the ``DATA`` constant below,
overridable with the ``RETAILDNA_DATA`` environment variable or the
``--data`` flag of ``run_pipeline.py``.
"""
from __future__ import annotations

import os
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]

# ---- the one place where the data folder is configured -------------------
DATA = Path(os.environ.get("RETAILDNA_DATA", ROOT / "xcelerate-metrix-case" / "data"))
# ---------------------------------------------------------------------------

ARTIFACTS = Path(os.environ.get("RETAILDNA_ARTIFACTS", ROOT / "artifacts"))
SUBMISSION = Path(os.environ.get("RETAILDNA_SUBMISSION", ROOT / "submission"))
ANALYTICS = ROOT / "analytics"

SEED = 42
# Forecast model: "ensemble" (v1.3: 0.5 LightGBM + 0.5 CatBoost; new outlets -> LightGBM with peer features)
# or "lgbm" (v1.1/v1.2 production LightGBM, kept as the fallback). Env RETAILDNA_MODEL or run_pipeline --model.
MODEL_VARIANT = os.environ.get("RETAILDNA_MODEL", "ensemble")
HIST_START = pd.Timestamp("2025-12-01")
HIST_END = pd.Timestamp("2026-11-29")  # last day of history
N_MONTHS = 12
MAX_NEW_PER_REP = 15
# Months of history considered "the most recent month" for stability checks
LAST_MONTH = "2026-11"

GROUP_CODES = {
    "Импульс": "impulse",
    "Шоколад плиточный": "chocolate",
    "Напитки и энергетики": "drinks",
    "Снеки": "snacks",
    "Корма для животных": "petfood",
}


def set_data_dir(path: str | Path) -> None:
    global DATA
    DATA = Path(path)
