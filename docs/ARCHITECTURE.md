# Архитектура RETAIL DNA

```
xcelerate-metrix-case/      исходный кейс (НЕ изменять): README, case.md, starter.ipynb, data/*.csv
ml/                         вся аналитика и ML (Python-пакет)
  config.py                 DATA — единственное место, где задаётся папка с данными; SEED, даты
  preprocessing/            load.py (чтение CSV), clean.py (дубли, ошибки количества, возвраты)
  features/                 history.py (история до месяца-среза), pair_features.py (признаки 3000×40 пар)
  models/                   baseline.py (официальный бейзлайн 1:1), forecaster.py (ансамбль v1.3 LightGBM + CatBoost, резерв — LightGBM-гибрид; OOF), parallel.py (обучение CatBoost в процессах по ресурсам машины, v1.4)
  segmentation/             categories.py (категории A…F + KA по товару, выбор k, описания)
  recommendations/          risk.py (P(продать партию), диапазон, ожидаемая польза),
                            explain.py (человеческие объяснения из SHAP), plan.py (current/new/do_not_sell/verify)
  evaluation/               metrics.py (официальные метрики), method_md.py (генерация method.md)
  pipeline.py               оркестратор: данные → модели → категории → план → отчёты → файлы
run_pipeline.py             ОДНА команда: артефакты + сабмит
artifacts/                  результат пайплайна для веб-приложения (parquet + json), не коммитится
submission/                 categories.csv, forecast.csv, plan.csv, method.md
analytics/                  отчёт о качестве данных (генерируется)
backend/app/                FastAPI
  core/config.py            пути, брендинг, CORS
  services/store.py         загрузка артефактов в память один раз
  services/*.py             бизнес-логика ответов (overview, outlets, products, forecast, reps/risk)
  schemas/api.py            Pydantic-схемы контракта
  routes/api.py             тонкий слой HTTP
frontend/                   React + TS + Vite + Tailwind + ECharts + TanStack Query
tests/                      pytest: API-контракт, правила сабмита
docs/                       API_CONTRACT, MODEL_EXPLANATION, TEAM_WORKFLOW, NEXT_STEPS
```

## Поток данных

```
CSV (data/) ──► clean ──► History(cutoff) ──► grid features (120 000 пар)
                                   │                    │
            backtest (срезы M=янв…авг) ─────────────────┤
                                                        ▼
            val_pairs ──► Forecaster (OOF-оценка, финальное обучение) ──► pred, SHAP
                                                        ▼
                     risk (P(партия), диапазон, EV) ──► categories ──► plan
                                                        ▼
                       artifacts/*.parquet + model_report.json ──► FastAPI ──► React
                       submission/*.csv + method.md
```

## Ключевые решения

* **Модели не обучаются в веб-приложении.** API читает готовые артефакты (`services/store.py`), время ответа 5–150 мс.
  Новая модель = перезапуск `run_pipeline.py` + рестарт API.
* **Один источник логики.** Тексты объяснений (`ml/recommendations/explain.py`) и правила плана используются и в
  сабмите, и в API — цифры на сайте и в `plan.csv` совпадают.
* **Утечки нет.** Признаки строятся только из отгрузок до среза; метки val используются только как цель; оценка —
  out-of-fold с группировкой по точкам. Бэктест-строки строятся из истории, обрезанной до месяца постановки.
* **Контракт API** (`docs/API_CONTRACT.md`) — граница между фронтендом и ML/бэкендом.
* **Детерминизм.** `SEED=42`, фиксированные сиды LightGBM, без случайных разбиений (GroupKFold).
