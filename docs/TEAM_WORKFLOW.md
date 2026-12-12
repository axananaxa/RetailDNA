# Командный процесс

## Роли и владение файлами

| Участник | Зона | Владеет | Не трогает без согласования |
|---|---|---|---|
| 1 — ML, бэкенд, интеграция | модели, пайплайн, API | `ml/`, `backend/`, `run_pipeline.py`, `requirements.txt` | `frontend/src/**` |
| 2 — фронтенд, дизайн, UX | интерфейс | `frontend/**` | `ml/`, `backend/` |
| 3 — данные, тесты, бизнес-анализ | валидация, отчёты | `tests/`, `analytics/`, `docs/MODEL_EXPLANATION.md`, ноутбуки в `analytics/notebooks/` | код моделей (только через PR участника 1) |

Общие файлы — меняются только PR с ревью двух человек: `docs/API_CONTRACT.md`, `backend/app/schemas/api.py`,
`frontend/src/types/api.ts`, `CLAUDE.md`.

## Ветки

* `main` — всегда рабочая: пайплайн проходит, тесты зелёные, `npm.cmd run build` собирается.
* Ветки задач: `ml/<кратко>`, `fe/<кратко>`, `data/<кратко>`, `docs/<кратко>`.
* Коротко живущие ветки (≤ 1 дня на хакатоне), rebase на `main` перед PR, squash-merge.

## Изменение контракта API

1. PR меняет одновременно `docs/API_CONTRACT.md`, `backend/app/schemas/api.py`, сервис в `backend/app/services/` и
   `frontend/src/types/api.ts`.
2. Новые поля — только добавлять (обратная совместимость); удаление — после того как фронтенд перестал их читать.
3. `pytest tests/test_api.py` должен проходить.

## Замена модели (участник 1)

* Новая модель реализует то же, что `Forecaster.fit_predict`: OOF-прогнозы для val, прогноз для всей сетки, остатки.
* Добавить её в `MODEL_DESCRIPTIONS` и в сравнение — страница «Интеллект модели» покажет её автоматически.
* Метрику сравнивать только по OOF (GroupKFold по точкам). Никогда не оценивать на строках, на которых обучали.

## Перед merge в main

```powershell
.venv\Scripts\python.exe run_pipeline.py
.venv\Scripts\python.exe -m pytest -q
cd frontend; npm.cmd run build
```
