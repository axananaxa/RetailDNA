"""Data-integrity check: API <-> artifacts/model_report.json <-> submission/*.csv. Read-only.
usage: .venv/bin/python qa/integrity.py [repo_root]   (API_URL env, default http://127.0.0.1:8000)
Rounding note: the API serves unrounded units (≤ 0.05 pcs vs plan.csv); the rep CSV export equals plan.csv exactly."""
import json, math, sys, urllib.request
from pathlib import Path
import pandas as pd

import os
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
API = os.environ.get("API_URL", "http://127.0.0.1:8000") + "/api"
ok, bad = [], []
def get(p): return json.load(urllib.request.urlopen(API + p, timeout=60))
def post(p, body):
    r = urllib.request.Request(API + p, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(r, timeout=60))
def check(name, cond, detail=""):
    (ok if cond else bad).append(f"{'PASS' if cond else 'FAIL'}  {name}{' — ' + detail if detail else ''}")
close = lambda a, b, tol=1e-6: a is not None and b is not None and abs(float(a) - float(b)) <= tol * max(1, abs(float(b)))

rep = json.load(open(ROOT / "artifacts/model_report.json", encoding="utf-8"))
m = get("/model")
check("model.selected = report.selected", m["selected"] == rep["selected"], m["selected"])
rm = {x["name"]: x for x in rep["models"]}
diff = [x["name"] for x in m["models"] if any(not (x.get(k) == rm[x["name"]].get(k) or close(x.get(k), rm[x["name"]].get(k))) for k in ("logmae", "wape", "n") if rm[x["name"]].get(k) is not None)]
check("метрики всех моделей в /api/model = model_report.json", not diff, f"расхождения: {diff}" if diff else f"{len(m['models'])} моделей")
sel = rm[rep["selected"]]; base = rm.get("baseline")
check("baseline присутствует", base is not None)
check("feature_importance совпадает", [f["feature"] for f in m.get("feature_importance", [])] == [f["feature"] for f in rep.get("feature_importance", [])])

ov = get("/overview")
osel = ov.get("model") or {}
check("overview.model LogMAE = выбранной модели", close(osel.get("logmae"), sel["logmae"]), f"{osel.get('logmae')} vs {sel['logmae']}")
if base: check("overview.model baseline LogMAE = baseline", close(osel.get("baseline_logmae"), base["logmae"]), f"{osel.get('baseline_logmae')} vs {base['logmae']}")

plan = pd.read_csv(ROOT / "submission/plan.csv")
new = plan[plan.action == "new"]
k = ov["kpis"]
check("overview: число новых = plan.csv", int(k["rec_new_count"]) == len(new), f"{k['rec_new_count']} vs {len(new)}")
check("overview: сумма новых = plan.csv", close(k["rec_new_amount_kzt"], new.amount_kzt.sum(), 1e-6), f"{k['rec_new_amount_kzt']} vs {new.amount_kzt.sum()}")
check("overview: шт новых = plan.csv", close(k["rec_new_units"], new.units.sum(), 1e-6), f"{k['rec_new_units']} vs {new.units.sum():.1f}")
check("overview: кг новых = plan.csv", close(k["rec_new_kg"], new.kg.sum(), 1e-4), f"{k['rec_new_kg']} vs {new.kg.sum():.2f}")
check("overview: «не продавать» = plan.csv", int(k["dns_count"]) == int((plan.action == "do_not_sell").sum()), f"{k['dns_count']}")

# case rules on submission
per_rep = new.groupby("rep_id").size()
check("≤ 15 новых на ТП", per_rep.max() <= 15, f"max {per_rep.max()}, ТП {per_rep.size}")
prods = {p["sku_id"]: p for p in get("/products")}
pr = new.assign(price=new.sku_id.map(lambda s: prods[s]["price_kzt"]), w=new.sku_id.map(lambda s: prods[s]["weight_kg"]))
check("amount_kzt = units × price (округлённые шт)", ((pr.units * pr.price).round(0) - pr.amount_kzt).abs().max() < 1.0)
check("kg = units × weight", ((pr.units * pr.w) - pr.kg).abs().max() < 0.011)

# rep R01 API vs plan.csv
r01 = get("/reps/R01")
api_new = {(x["outlet_id"], x["sku_id"]): x for x in r01["new"]}
csv_new = new[new.rep_id == "R01"]
mism = [(o, s) for o, s, u, a in csv_new[["outlet_id", "sku_id", "units", "amount_kzt"]].itertuples(index=False)
        if (o, s) not in api_new or not close(api_new[(o, s)]["units"], u, 1e-3) or not close(api_new[(o, s)]["amount_kzt"], a, 1e-3)]
check("R01: новые постановки API = plan.csv (шт, ₸)", not mism and len(api_new) == len(csv_new), f"{len(api_new)} строк, расхождений {len(mism)}")
for x in r01["new"]:
    if x.get("p_pack") is not None and not (0 <= x["p_pack"] <= 1): bad.append(f"FAIL  p_pack вне [0,1] {x['outlet_id']}×{x['sku_id']}")
check("R01: риск ∈ low/medium/high", all(x["risk"] in ("low", "medium", "high") for x in r01["new"]))

# forecast for a recommended pair = recommendation, interval contains point
x = r01["new"][0]
f = get(f"/forecast?outlet_id={x['outlet_id']}&sku_id={x['sku_id']}")
p = f["prediction"]
check(f"forecast {x['outlet_id']}×{x['sku_id']}: units = рекомендации", close(p["units"], x["units"], 1e-3), f"{p['units']} vs {x['units']}")
check("forecast: low ≤ units ≤ high", p["low"] <= p["units"] <= p["high"], f"{p['low']} ≤ {p['units']} ≤ {p['high']}")
check("forecast: amount = units × price", abs(p["amount_kzt"] - round(p["units"] * f["product"]["price_kzt"])) <= 1, f"{p['amount_kzt']} vs {p['units']}×{f['product']['price_kzt']}")
fc = pd.read_csv(ROOT / "submission/forecast.csv")
t = fc.iloc[0]
ft = get(f"/forecast?outlet_id={t.outlet_id}&sku_id={t.sku_id}")
check(f"forecast.csv {t.outlet_id}×{t.sku_id} = API", close(ft["prediction"]["units"], t.units_per_month, 1e-2), f"{ft['prediction']['units']} vs {t.units_per_month}")

# simulate totals = sum of items
sim = post("/simulate", {"outlet_id": x["outlet_id"], "sku_ids": [y["sku_id"] for y in r01["new"] if y["outlet_id"] == x["outlet_id"]][:3]})
items = [i for i in sim["items"] if i.get("eligible")]
check("simulate: totals.units = Σ items", close(sim["totals"]["units"], sum(i["units"] for i in items), 1e-3))
check("simulate: totals.amount = Σ items", close(sim["totals"]["amount_kzt"], sum(i["amount_kzt"] for i in items), 1e-3))

print("\n".join(ok + bad)); print(f"\n{len(ok)} PASS, {len(bad)} FAIL")
sys.exit(1 if bad else 0)
