"""Live check of the REAL commercial API (API_COMMERCIAL.md) — run on the machine where the backend with the module runs.

    .venv/bin/python qa/commercial_live.py              # API_URL env, default http://127.0.0.1:8000
Read-only: only GET and POST /api/commercial/optimize (a scenario, never changes the plan or submission).
Checks invariants of every response (not hard-coded numbers) and prints which solver states were actually observed.
"""
import json, os, sys, urllib.error, urllib.request

API = os.environ.get("API_URL", "http://127.0.0.1:8000") + "/api"
ok, bad, info = [], [], []
seen_status, seen_gap = set(), set()


def call(path, body=None):
    req = urllib.request.Request(API + path, data=None if body is None else json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"} if body is not None else {})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            raw = r.read()
            ct = r.headers.get("content-type", "")
            if "json" not in ct:   # e.g. SPA index.html served for an unknown /api path
                return -r.status, None
            return r.status, json.loads(raw)
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.load(e)
        except Exception:
            return e.code, None


def check(name, cond, detail=""):
    (ok if cond else bad).append(f"{'PASS' if cond else 'FAIL'}  {name}{' — ' + str(detail) if detail else ''}")


def block_ok(name, b, provenance=None):
    check(f"{name}: обёртка CommercialBlock", isinstance(b, dict) and {"available", "provenance", "status", "data", "notes_ru", "assumptions_ru", "source"} <= set(b))
    if provenance and b.get("available"):
        check(f"{name}: provenance = {provenance}", b.get("provenance") == provenance, b.get("provenance"))
    return b.get("data") if b.get("available") else None


def optimize(label, body, rep_max=None):
    st, b = call("/commercial/optimize", body)
    if st != 200:
        check(f"optimize[{label}] HTTP 200", False, f"HTTP {st}: {b}")
        return None
    d = block_ok(f"optimize[{label}]", b, "scenario")
    if d is None:
        info.append(f"optimize[{label}]: available=false")
        return None
    s = d["summary"]; rows = d.get("rows") or []
    seen_status.add(d["status"]); seen_gap.add("null" if s.get("mip_gap") is None else ("0" if s["mip_gap"] == 0 else ">0"))
    check(f"optimize[{label}] статус из списка", d["status"] in ("optimal", "time_limit", "infeasible", "unbounded", "error"), d["status"])
    if d["status"] == "optimal" and d["feasible"]:
        check(f"optimize[{label}] optimal → mip_gap = 0", s.get("mip_gap") == 0, s.get("mip_gap"))
    if not d["feasible"]:
        check(f"optimize[{label}] недопустимо → rows=[] и tradeoff=null", rows == [] and d.get("tradeoff") is None)
        return d
    n = len(rows)
    check(f"optimize[{label}] placements = len(rows)", s["placements"] == n, f"{s['placements']} vs {n}")
    ev = sum(r["expected_value_kzt"] for r in rows); bud = sum(r["first_pack_cost_kzt"] for r in rows); rk = sum(r["expected_frozen_kzt"] for r in rows)
    check(f"optimize[{label}] Σ пользы строк = summary", abs(ev - s["expected_value_kzt"]) <= max(1, 1e-6 * abs(ev)), f"{ev:.0f} vs {s['expected_value_kzt']:.0f}")
    check(f"optimize[{label}] Σ первых партий = budget_used", abs(bud - s["budget_used_kzt"]) <= max(1, 1e-6 * bud), f"{bud:.0f} vs {s['budget_used_kzt']:.0f}")
    check(f"optimize[{label}] Σ заморозки = expected_risk", abs(rk - s["expected_risk_kzt"]) <= max(1, 1e-6 * max(rk, 1)), f"{rk:.0f} vs {s['expected_risk_kzt']:.0f}")
    mp = body.get("min_p", 0.5)
    check(f"optimize[{label}] p_pack ≥ min_p у всех строк", all(r["p_pack"] >= mp - 1e-9 for r in rows), mp)
    per = {}
    for r in rows:
        per[r["rep_id"]] = per.get(r["rep_id"], 0) + 1
    lim = body.get("max_per_rep", 15)
    check(f"optimize[{label}] ≤ {lim} постановок на ТП", not per or max(per.values()) <= lim, max(per.values()) if per else 0)
    if body.get("max_per_outlet"):
        po = {}
        for r in rows:
            po[r["outlet_id"]] = po.get(r["outlet_id"], 0) + 1
        check(f"optimize[{label}] ≤ max_per_outlet", max(po.values()) <= body["max_per_outlet"])
    for u in d.get("limit_usage") or []:
        if u.get("budget_limit_kzt") is not None:
            check(f"optimize[{label}] бюджет не превышен ({u.get('rep_id') or 'команда'})", u["budget_used_kzt"] <= u["budget_limit_kzt"] + 1e-6, f"{u['budget_used_kzt']:.0f} ≤ {u['budget_limit_kzt']:.0f}")
            check(f"optimize[{label}] остаток = лимит − расход", abs(u["budget_remaining_kzt"] - (u["budget_limit_kzt"] - u["budget_used_kzt"])) <= 1)
        if u.get("risk_limit_kzt") is not None:
            check(f"optimize[{label}] заморозка не превышена ({u.get('rep_id') or 'команда'})", u["risk_used_kzt"] <= u["risk_limit_kzt"] + 1e-6)
    if body.get("rep_id"):
        check(f"optimize[{label}] только ТП {body['rep_id']}", all(r["rep_id"] == body["rep_id"] for r in rows))
    info.append(f"optimize[{label}]: {d['status']}, mip_gap={s.get('mip_gap')}, n={n}, EV={s['expected_value_kzt']:.0f}, бюджет={s['budget_used_kzt']:.0f}, {s.get('solve_ms')} мс")
    return d


st, idx = call("/commercial")
check("GET /api/commercial (JSON)", st == 200, "модуль не найден: " + ("HTML вместо JSON (SPA перехватывает /api/*)" if st == -200 else f"HTTP {st}"))
if st != 200:
    print("\n".join(ok + bad)); sys.exit(1)
info.append("индекс: " + ", ".join(f"{k}={'да' if v.get('available') else 'нет'}" for k, v in idx.items()))

# baseline (no limits) must equal the official plan for the rep
base = optimize("R01 без лимитов", {"rep_id": "R01"})
st, rep = call("/reps/R01")
if base and base["feasible"] and st == 200:
    check("без лимитов: число постановок = baseline", base["summary"]["placements"] == base["summary"]["baseline"]["placements"])
    off = {(r["outlet_id"], r["sku_id"]) for r in rep["new"]}
    mine = {(r["outlet_id"], r["sku_id"]) for r in base["rows"]}
    info.append(f"без лимитов R01: совпадение с официальным планом {len(off & mine)}/{len(off)}")
# budget limit at ~half of the baseline budget
if base and base["feasible"]:
    half = round(base["summary"]["baseline"]["budget_used_kzt"] / 2)
    optimize("R01 бюджет 50%", {"rep_id": "R01", "budget_kzt": half})
    optimize("R01 риск-лимит 50%", {"rep_id": "R01", "max_risk_kzt": round(base["summary"]["baseline"]["expected_risk_kzt"] / 2) or 1})
# valid empty plan: zero budget
e = optimize("R01 бюджет 0 (пустой план)", {"rep_id": "R01", "budget_kzt": 0})
if e:
    check("бюджет 0 → допустимый пустой план (feasible, rows=[])", e["feasible"] and e["rows"] == [], f"feasible={e['feasible']}, rows={len(e['rows'])}")
# team-wide (more likely to hit the 1.5 s time limit)
optimize("команда total бюджет", {"scope": "total", "budget_kzt": 3_000_000, "min_p": 0.6})
optimize("команда per_rep бюджет+риск", {"scope": "per_rep", "budget_kzt": 60_000, "max_risk_kzt": 5_000, "max_per_outlet": 1})
# errors
st, _ = call("/commercial/optimize", {"rep_id": "R999"}); check("неизвестный rep_id → HTTP 404", st == 404, st)
st, _ = call("/commercial/optimize", {"budget_kzt": -1}); check("отрицательный бюджет → HTTP 422", st == 422, st)
st, _ = call("/commercial/optimize", {"unknown_field": 1}); check("неизвестное поле → HTTP 422", st == 422, st)

# other blocks
for path, prov in (("/commercial/replay", "historical"), ("/commercial/dns-quality", None), ("/commercial/intervals-quality", "forecast"),
                   ("/commercial/season", "scenario"), ("/commercial/optimize/frontier", "scenario")):
    st, b = call(path)
    check(f"GET {path}", st == 200, f"HTTP {st}")
    if st == 200:
        d = block_ok(path, b, prov)
        info.append(f"{path}: available={b.get('available')}, status={b.get('status')}")
        if path.endswith("dns-quality") and d:
            rc = d.get("rules_compare")
            info.append("R1: " + (f"выбрано {rc['choice']['rule']}, точность R1 {rc['rules']['R1']['all_cutoffs']['precision_pairs']:.3f}" if rc else "rules_compare отсутствует"))
        if path.endswith("intervals-quality") and d:
            check("интервалы: 0 ≤ покрытие ≤ 1", 0 <= d["coverage"] <= 1, d["coverage"])
# P10–P90 present and ordered for the rep's new rows
if st == 200 and rep:
    q = [r for r in rep["new"] if r.get("p10_units") is not None and r.get("p90_units") is not None]
    check("P10/P90 есть в новых постановках R01", len(q) > 0, f"{len(q)}/{len(rep['new'])}")
    check("P10 ≤ P50 ≤ P90", all(r["p10_units"] <= (r.get("p50_units") or r["p10_units"]) <= r["p90_units"] for r in q))
# CSV export unchanged
try:
    with urllib.request.urlopen(API + "/reps/R01/export.csv", timeout=60) as r:
        head = r.read().decode("utf-8-sig").splitlines()
    check("CSV R01 отдаётся", head and head[0].startswith("rep_id"), f"{len(head) - 1} строк")
except Exception as ex:
    check("CSV R01 отдаётся", False, ex)

print("\n".join(ok + bad))
print("\n" + "\n".join("INFO  " + x for x in info))
print(f"\nнаблюдались статусы: {sorted(seen_status)}; mip_gap: {sorted(seen_gap)}")
print("не наблюдались (проверить отдельно или по тестам с ответами по контракту):",
      sorted({"optimal", "time_limit"} - seen_status), sorted({"null", "0"} - seen_gap))
print(f"\n{len(ok)} PASS, {len(bad)} FAIL")
sys.exit(1 if bad else 0)
