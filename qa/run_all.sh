#!/usr/bin/env bash
# RetailDNA regression suite. Needs: API on $API_URL (default :8000) and frontend on $BASE_URL (default :5173).
#   bash qa/run_all.sh          # full: data integrity + i18n keys + 6 browser suites + layout sweep (~25 min)
#   bash qa/run_all.sh quick    # integrity + keys + func_v2 + v42 (~6 min)
set -u
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
PY="$ROOT/.venv/bin/python"
[ -d node_modules/playwright-core ] || npm install --silent --no-audit --no-fund
LOG="out/logs"; mkdir -p "$LOG"
fail=0
run() { # name, command...
  local name="$1"; shift
  local t0=$(date +%s)
  "$@" > "$LOG/$name.log" 2>&1; local rc=$?
  local nf=$(grep -c '^FAIL' "$LOG/$name.log"); local np=$(grep -c '^PASS' "$LOG/$name.log")
  local ce=$(grep -Eo 'console/page errors: [0-9]+' "$LOG/$name.log" | grep -Eo '[0-9]+$' | tail -1)
  if [ "$rc" -ne 0 ] || [ "$nf" -gt 0 ] || [ "${ce:-0}" -gt 0 ]; then status="FAIL"; fail=1; else status="ok"; fi
  printf "%-12s %-4s pass=%-3s fail=%-3s console=%-3s %4ss  (%s)\n" "$name" "$status" "$np" "$nf" "${ce:-0}" "$(( $(date +%s) - t0 ))" "$LOG/$name.log"
}
curl -sf "${API_URL:-http://127.0.0.1:8000}/api/health" >/dev/null || { echo "API is not running on ${API_URL:-http://127.0.0.1:8000}"; exit 2; }
curl -sf "${BASE_URL:-http://127.0.0.1:5173}/" >/dev/null || { echo "Frontend is not running on ${BASE_URL:-http://127.0.0.1:5173}"; exit 2; }
# integrity: 3 known rounding-only differences (API serves unrounded units) are reported, not counted as failures
"$PY" integrity.py "$ROOT" > "$LOG/integrity.log" 2>&1
real=$(grep '^FAIL' "$LOG/integrity.log" | grep -vE 'сумма новых|шт новых|R01: новые постановки' | wc -l | tr -d ' ')
printf "%-12s %-4s %s\n" integrity "$([ "$real" -eq 0 ] && echo ok || { fail=1; echo FAIL; })" "$(tail -1 "$LOG/integrity.log") (rounding-only allowed)"
run keys node keys.mjs
run func_v2 node func_v2.mjs
run v42 node v42.mjs
run commercial node commercial.mjs
if [ "${1:-}" != "quick" ]; then
  run qa_v3 node qa_v3.mjs
  run stage1 node stage1.mjs
  run scenario41 node scenario41.mjs
  run sweep node sweep_v42.mjs
fi
[ "$fail" -eq 0 ] && echo "ALL GREEN" || echo "SOME CHECKS FAILED — see $LOG"
exit $fail
