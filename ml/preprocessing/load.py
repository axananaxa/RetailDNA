"""Raw data loading. Reads ONLY from the configured data folder."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from ml import config


@dataclass
class RawData:
    outlets: pd.DataFrame
    skus: pd.DataFrame
    reps: pd.DataFrame
    ship: pd.DataFrame
    val: pd.DataFrame
    test: pd.DataFrame


def load_raw(data_dir: Path | None = None) -> RawData:
    d = Path(data_dir or config.DATA)
    outlets = pd.read_csv(d / "outlets.csv")
    outlets["opened_at"] = pd.to_datetime(outlets["opened_at"])
    return RawData(
        outlets=outlets,
        skus=pd.read_csv(d / "skus.csv"),
        reps=pd.read_csv(d / "reps.csv"),
        ship=pd.read_csv(d / "shipments.csv"),
        val=pd.read_csv(d / "val_pairs.csv"),
        test=pd.read_csv(d / "test_pairs.csv"),
    )
