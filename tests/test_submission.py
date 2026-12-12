"""Validates submission/ against the official rules. Run after run_pipeline.py."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from ml import config  # noqa: E402

SUB = config.SUBMISSION
D = config.DATA


@pytest.fixture(scope="module")
def data():
    return {n: pd.read_csv(D / f"{n}.csv") for n in ["outlets", "skus", "reps", "val_pairs", "test_pairs"]} | {
        "ship": pd.read_csv(D / "shipments.csv", usecols=["outlet_id", "sku_id"])}


def test_files_exist():
    for f in ["categories.csv", "forecast.csv", "plan.csv", "method.md"]:
        assert (SUB / f).exists(), f


def test_forecast_covers_test_pairs(data):
    fc = pd.read_csv(SUB / "forecast.csv")
    assert list(fc.columns) == ["outlet_id", "sku_id", "units_per_month"]
    m = data["test_pairs"].merge(fc, on=["outlet_id", "sku_id"], how="left")
    assert len(fc) == len(data["test_pairs"])
    assert m["units_per_month"].notna().all()
    assert (fc["units_per_month"] >= 0).all() and np.isfinite(fc["units_per_month"]).all()


def test_categories(data):
    c = pd.read_csv(SUB / "categories.csv")
    assert list(c.columns) == ["outlet_id", "sku_id", "category"]
    assert len(c) == len(data["outlets"]) * len(data["skus"])
    assert not c.duplicated(["outlet_id", "sku_id"]).any()
    ka = set(data["outlets"].loc[data["outlets"]["is_key_account"] == 1, "outlet_id"])
    assert (c.loc[c["outlet_id"].isin(ka), "category"] == "KA").all()
    nk = c[~c["outlet_id"].isin(ka)]
    per = nk.groupby("sku_id")["category"].nunique()
    assert per.between(3, 6).all(), per.describe()


def test_plan_rules(data):
    p = pd.read_csv(SUB / "plan.csv")
    assert {"rep_id", "outlet_id", "sku_id", "action", "units", "amount_kzt", "kg"} <= set(p.columns)
    assert p["action"].isin(["current", "new", "do_not_sell"]).all()
    new = p[p["action"] == "new"]
    assert new.groupby("rep_id").size().max() <= config.MAX_NEW_PER_REP
    own = dict(zip(data["outlets"]["outlet_id"], data["outlets"]["rep_id"]))
    assert all(own[o] == r for o, r in zip(p["outlet_id"], p["rep_id"])), "row for another rep's outlet"
    shipped = set(zip(data["ship"]["outlet_id"], data["ship"]["sku_id"]))
    val = set(zip(data["val_pairs"]["outlet_id"], data["val_pairs"]["sku_id"]))
    for k in zip(new["outlet_id"], new["sku_id"]):
        assert k not in shipped, f"new row already shipped {k}"
        assert k not in val, f"new row is a val pair {k}"
    assert not new.duplicated(["outlet_id", "sku_id"]).any()


def test_plan_money_and_weight(data):
    p = pd.read_csv(SUB / "plan.csv").merge(data["skus"], on="sku_id")
    assert np.allclose(p["amount_kzt"], (p["units"] * p["price_kzt"]).round(0), atol=1)
    assert np.allclose(p["kg"], (p["units"] * p["weight_kg"]).round(2), atol=0.011)
    assert (p["units"] >= 0).all()


def test_probability_text_never_claims_certainty():
    """p_pack is a share of error scenarios, not a guarantee: never print 100% or 0%."""
    from ml.recommendations.explain import p_text
    assert p_text(1.0) == "≥99%" and p_text(0.995) == "≥99%"
    assert p_text(0.0) == "<1%"
    assert p_text(0.734) == "~73%"
    plan = pd.read_csv(SUB / "plan.csv")
    reasons = plan["reason"].dropna().astype(str)
    assert not reasons.str.contains(r"(?<![\d.,])100%").any()
    assert not reasons.str.contains(r"(?<![\d.,~<≥])0%").any()
