"""Unit tests for cleaning, leakage safety and the official baseline."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ml.evaluation.metrics import score  # noqa: E402
from ml.features.history import build_history  # noqa: E402
from ml.models.baseline import OfficialBaseline  # noqa: E402
from ml.preprocessing.clean import clean_shipments  # noqa: E402
from ml.preprocessing.load import load_raw  # noqa: E402


@pytest.fixture(scope="module")
def raw():
    return load_raw()


@pytest.fixture(scope="module")
def cleaned(raw):
    return clean_shipments(raw.ship, raw.skus)


def test_cleaning_synthetic():
    skus = pd.DataFrame({"sku_id": ["S1"], "price_kzt": [100], "min_pack": [12]})
    ship = pd.DataFrame({
        "doc_id": ["a", "a", "b", "c", "d"], "date": ["2026-01-01"] * 5, "outlet_id": ["O1"] * 5, "sku_id": ["S1"] * 5,
        "doc_type": ["отгрузка"] * 4 + ["возврат"],
        "units": [12, 12, 121, 1, -12], "amount_kzt": [1170, 1170, 1160, 1150, -1170]})
    df, rep = clean_shipments(ship, skus)
    assert rep.exact_duplicates == 1
    assert rep.quantity_errors_fixed == 2
    assert df.loc[df["doc_id"] == "b", "units"].item() == 12
    assert df.loc[df["doc_id"] == "c", "units"].item() == 12
    assert df.loc[df["doc_id"] == "d", "units"].item() == -12


def test_amounts_consistent_after_cleaning(cleaned, raw):
    df, _ = cleaned
    d = df[~df["is_return"]].merge(raw.skus[["sku_id", "price_kzt"]], on="sku_id")
    r = d["amount_kzt"] / (d["units"] * d["price_kzt"])
    assert (r.between(0.8, 1.02)).mean() > 0.999


def test_history_cutoff_has_no_future(cleaned, raw):
    df, _ = cleaned
    h = build_history(df, raw.outlets, raw.skus, cutoff_month="2026-08")
    assert h.clean["month"].max() == "2026-08"
    assert h.pairs["last"].max() <= pd.Timestamp("2026-08-31")


def test_official_baseline_reproduced(raw):
    bl = OfficialBaseline(raw.ship, raw.outlets, raw.skus)
    s = score(bl.predict(raw.val), raw.val["units_per_month"])
    # starter.ipynb self_check prints ratio 2.61 and pred/actual 1.42 for the baseline
    assert abs(s["ratio_x"] - 2.61) < 0.01
    assert abs(s["pred_actual"] - 1.42) < 0.01


def test_val_and_test_pairs_disjoint(raw):
    v = set(zip(raw.val["outlet_id"], raw.val["sku_id"]))
    t = set(zip(raw.test["outlet_id"], raw.test["sku_id"]))
    assert not (v & t)
