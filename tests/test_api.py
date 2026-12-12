"""API smoke + contract tests. Requires artifacts (python run_pipeline.py)."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient  # noqa: E402

from backend.app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def c():
    with TestClient(app) as client:
        yield client


GET_OK = ["/api/health", "/api/meta", "/api/overview", "/api/outlets/filters",
          "/api/outlets?page=2&sort=n_skus&order=asc", "/api/outlets/O0001", "/api/products", "/api/products/S19",
          "/api/segments/S19", "/api/forecast?outlet_id=O0001&sku_id=S16", "/api/reps", "/api/reps/R01",
          "/api/risk", "/api/risk?kind=pack_risk", "/api/risk?kind=low_demand", "/api/risk?kind=verify",
          "/api/model", "/api/supervisors", "/api/supervisors/SV1"]


@pytest.mark.parametrize("url", GET_OK)
def test_get_ok(c, url):
    r = c.get(url)
    assert r.status_code == 200, r.text[:300]


def test_404(c):
    assert c.get("/api/outlets/NOPE").status_code == 404
    assert c.get("/api/forecast?outlet_id=O0001&sku_id=S99").status_code == 404


def test_outlets_paging_and_filters(c):
    r = c.get("/api/outlets?type=АЗС&page_size=10").json()
    assert r["page_size"] == 10 and len(r["items"]) <= 10
    assert all(i["type"] == "АЗС" for i in r["items"])
    assert c.get("/api/outlets").json()["total"] == 3000


def test_rep_plan_rules(c):
    for rep in c.get("/api/reps").json():
        d = c.get(f"/api/reps/{rep['rep_id']}").json()
        assert len(d["new"]) <= 15
        for rec in d["new"]:
            assert rec["rep_id"] == rep["rep_id"]
            assert abs(rec["amount_kzt"] - rec["units"] * rec["price_kzt"]) <= 1


def test_simulate(c):
    r = c.post("/api/simulate", json={"outlet_id": "O0001", "sku_ids": ["S16", "S19"]})
    assert r.status_code == 200
    assert "disclaimer" in r.json()
    assert c.post("/api/simulate", json={"outlet_id": "O0001", "sku_ids": []}).status_code == 422


def test_export_csv(c):
    r = c.get("/api/reps/R01/export.csv")
    assert r.status_code == 200 and r.content.startswith("﻿".encode("utf-8"))
