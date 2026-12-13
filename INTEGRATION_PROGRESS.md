# INTEGRATION_PROGRESS — финальная интеграция RetailDNA

Ветка: `integration/final-retaildna` (локальная, upstream не задан, не отправлена).
Основа: `origin/feature/ml-v1.4` (`e690da9`) + merge `feature/kanat-v4` (`aec8945`) → `8025980` (без конфликтов).
`main`, `development` и исходные feature-ветки не менялись.

## 1. Проверка актуальности (13.12.2026)
- `git fetch --prune`: новых веток/коммитов ML после `e690da9` нет. Ветки: main `eeed187` (v1.0), development `ec58221` (v1.1),
  feature/ml-v1.2 `e39503e` (v1.3, входит в v1.4), feature/ml-v1.4 `e690da9`, feature/kanat `ff4d091`, feature/kanat-v4 `aec8945`.
- Признаков незавершённой работы ML нет: v1.4 = ускорение пайплайна + исследования, production-модель v1.3 (ансамбль) сохранена,
  кандидаты C1/C2 отклонены по заранее заданным критериям. Устаревшая фраза в PROJECT_STATUS.md («не закоммичено…»).

## 2. Окружение
- macOS, 12 CPU, 24 ГБ RAM, `.venv` Python 3.14.7; установлен `catboost 1.2.10` (lightgbm 4.7.0).

## 3. Шаги
- [x] Интеграционная ветка + merge frontend
- [x] Полный пайплайн, прогон 1 (время, артефакты, submission vs коммит ML)
- [x] Прогон 2 — детерминированность
- [x] pytest
- [x] Перезапуск FastAPI на новых артефактах, проверка selected = ensemble_v13
- [x] Frontend: переводы 47 признаков и 2 новых моделей (RU/KK/EN); подписи признаков в RU из словаря («отгрузки» вместо «продажи»);
      пометка «объяснения — по LightGBM-части ансамбля» (Forecast Lab, Интеллект модели) — `hooks/useExplainScope.ts`
- [x] Проверка достоверности данных (API ↔ model_report ↔ UI)
- [x] QA frontend (tsc, build, регрессия, 375–1440 × 3 языка, сквозной сценарий)
- [x] Итоговый отчёт `INTEGRATION_REPORT.md` + скриншоты

## Журнал
- Прогоны пайплайна 165/162/162 с; детерминированность подтверждена; pytest 39 passed; API selected=ensemble_v13.
- Сабмит пересчитан на arm64 (k=5, LogMAE 0,4894) ≠ сабмит Акберена (k=6, 0,4891) — решение за командой (см. отчёт п. 9.1).
- Итог: `INTEGRATION_REPORT.md`. Контрольная точка — коммит на `integration/final-retaildna` (локально, без push).
