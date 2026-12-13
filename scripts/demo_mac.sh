#!/usr/bin/env bash
# RetailDNA Live Demo on macOS — one process: FastAPI serves the API and the built site on http://127.0.0.1:8000
#
#   bash scripts/demo_mac.sh setup    # once: .venv + Python deps (incl. catboost), npm install, production build
#   bash scripts/demo_mac.sh start    # start the demo server in the background and open the browser
#   bash scripts/demo_mac.sh check    # pre-demo checklist: model, data, key pages, demo IDs
#   bash scripts/demo_mac.sh status | stop | logs
#
# Safety: never overwrites submission/. If artifacts/ is missing, the pipeline writes the submission copy into
# .demo/submission (artifacts/ is regenerated; the official submission/ stays as committed).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
PORT="${DEMO_PORT:-8000}"
URL="http://127.0.0.1:$PORT"
PY="$ROOT/.venv/bin/python"
STATE="$ROOT/.demo"; mkdir -p "$STATE"
PIDF="$STATE/server.pid"; LOGF="$STATE/server.log"
# Demo scenario IDs (Обзор → O2947 → Store DNA → S37 → прогноз → What-if → план R01 → CSV)
DEMO_OUTLET="${DEMO_OUTLET:-O2947}"; DEMO_SKU="${DEMO_SKU:-S37}"; DEMO_REP="${DEMO_REP:-R01}"; DEMO_SV="${DEMO_SV:-SV1}"

say() { printf "\033[1m%s\033[0m\n" "$*"; }
running() { [ -f "$PIDF" ] && kill -0 "$(cat "$PIDF")" 2>/dev/null; }

setup() {
  say "1/4 Python venv"
  [ -x "$PY" ] || python3 -m venv .venv
  "$PY" -m pip install -q -r requirements.txt
  say "2/4 Frontend dependencies"
  (cd frontend && npm install --silent --no-audit --no-fund)
  say "3/4 Production build (frontend/dist)"
  (cd frontend && npm run build >/dev/null) && echo "   built"
  say "4/4 Model artifacts"
  if [ -f artifacts/model_report.json ]; then
    echo "   artifacts/ present ($(grep -o '"generated_at": *"[^"]*"' artifacts/model_report.json | head -1))"
  else
    echo "   artifacts/ missing → full pipeline (~3 min on Apple M4; submission copy → .demo/submission)"
    "$PY" run_pipeline.py --submission "$STATE/submission"
  fi
}

start() {
  if running; then echo "already running: $URL (pid $(cat "$PIDF"))"; return; fi
  [ -d frontend/dist ] || { echo "frontend/dist missing → run: bash scripts/demo_mac.sh setup"; exit 1; }
  [ -f artifacts/model_report.json ] || { echo "artifacts missing → run: bash scripts/demo_mac.sh setup"; exit 1; }
  if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "port $PORT is busy (another API?). Stop it or set DEMO_PORT=8010."; exit 1
  fi
  nohup "$PY" -m uvicorn backend.app.main:app --host 127.0.0.1 --port "$PORT" > "$LOGF" 2>&1 &
  echo $! > "$PIDF"
  for _ in $(seq 1 60); do curl -sf "$URL/api/health" >/dev/null && break; sleep 0.5; done
  curl -sf "$URL/api/health" >/dev/null || { echo "server did not start, see $LOGF"; exit 1; }
  echo "demo: $URL  (pid $(cat "$PIDF"), log $LOGF)"
  [ "${NO_BROWSER:-0}" = 1 ] || open "$URL/"
}

stop() {
  if running; then kill "$(cat "$PIDF")" && rm -f "$PIDF" && echo "stopped"; else echo "not running"; rm -f "$PIDF"; fi
}

check() {
  local ok=0 bad=0 T="$STATE/check.tmp"
  get() { curl -sf -o "$T" "$URL$1"; }   # to a file: no SIGPIPE false negatives with pipefail
  c() { if eval "$2" >/dev/null 2>&1; then printf "  \033[32m✓\033[0m %s\n" "$1"; ok=$((ok+1)); else printf "  \033[31m✗\033[0m %s\n" "$1"; bad=$((bad+1)); fi; }
  say "Pre-demo checklist ($URL)"
  c "API отвечает" "curl -sf $URL/api/health"
  c "сайт отдаётся (frontend/dist)" "curl -sf $URL/ | grep -q '<div id=\"root\">'"
  local m; m="$(curl -sf "$URL/api/model" || true)"
  echo "    модель: $(echo "$m" | "$PY" -c 'import json,sys;d=json.load(sys.stdin);s=[x for x in d["models"] if x["name"]==d["selected"]][0];b=[x for x in d["models"] if x["name"]=="baseline"][0];print(d["selected"],"| LogMAE",s["logmae"],"vs baseline",b["logmae"],"| k =",d["segmentation"]["chosen_k"],"| отчёт",d.get("generated_at"))' 2>/dev/null || echo '?')"
  c "артефакты модели на месте" "[ -f artifacts/model_report.json ]"
  c "обзор: KPI и план" "get /api/overview && grep -q rec_new_count $T"
  c "точка $DEMO_OUTLET" "curl -sf $URL/api/outlets/$DEMO_OUTLET"
  c "прогноз $DEMO_OUTLET × $DEMO_SKU" "get '/api/forecast?outlet_id=$DEMO_OUTLET&sku_id=$DEMO_SKU' && grep -q prediction $T"
  c "рекомендация $DEMO_OUTLET × $DEMO_SKU в новых постановках $DEMO_REP" "get /api/reps/$DEMO_REP && $PY -c 'import json,sys;d=json.load(open(sys.argv[1]));sys.exit(0 if any(x[\"outlet_id\"]==sys.argv[2] and x[\"sku_id\"]==sys.argv[3] for x in d[\"new\"]) else 1)' $T $DEMO_OUTLET $DEMO_SKU"
  c "What-if $DEMO_OUTLET" "curl -sf -X POST -H 'Content-Type: application/json' -d '{\"outlet_id\":\"$DEMO_OUTLET\",\"sku_ids\":[\"$DEMO_SKU\"]}' -o $T $URL/api/simulate && grep -q totals $T"
  c "CSV плана $DEMO_REP" "get /api/reps/$DEMO_REP/export.csv && head -1 $T | grep -q rep_id"
  c "супервайзер $DEMO_SV" "curl -sf $URL/api/supervisors/$DEMO_SV"
  c "риски" "curl -sf '$URL/api/risk?kind=do_not_sell'"
  echo "  итого: $ok ok, $bad проблем"
  [ "$bad" -eq 0 ]
}

case "${1:-}" in
  setup) setup ;;
  start) start ;;
  stop) stop ;;
  status) running && echo "running: $URL (pid $(cat "$PIDF"))" || echo "not running" ;;
  logs) tail -n 50 "$LOGF" ;;
  check) check ;;
  *) sed -n 2,11p "$0" ;;
esac
