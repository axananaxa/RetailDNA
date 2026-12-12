# Контролируемые эксперименты (аудит v1.1)

Результаты — в `docs/EXPERIMENTS.md`. Все скрипты используют одни и те же признаки, бэктест и
5 фолдов GroupKFold по точкам, что и `ml/models/forecaster.py`.

```powershell
.venv\Scripts\python.exe ml\experiments\prep.py      # кэш признаков -> artifacts\experiments\cache.pkl (~40 с)
.venv\Scripts\python.exe ml\experiments\e1.py        # функции потерь, вес бэктеста (сохраняет ref_oof.npy — нужен остальным)
.venv\Scripts\python.exe ml\experiments\e2.py        # структура остатков, нули, хвост
.venv\Scripts\python.exe ml\experiments\e3.py        # гранулярность ответа, OOF на исторических постановках по типам
.venv\Scripts\python.exe ml\experiments\e4.py        # горизонт цели бэктеста, ансамбли, HistGB
.venv\Scripts\python.exe ml\experiments\e5.py        # парный бутстреп, поправки по SKU/группе (вложенная CV)
.venv\Scripts\python.exe ml\experiments\e6.py        # стратегии рекомендаций (S3) на OOF
.venv\Scripts\python.exe ml\experiments\e7.py        # сегментация: основа категорий, k, стабильность
```

v1.2 — признаки спроса у похожих точек (`neighbor_features.py`, в production не используются):

```powershell
.venv\Scripts\python.exe ml\experiments\prep_nb.py   # признаки соседей на каждом срезе бэктеста -> cache_nb.pkl (~30 с)
cd ml\experiments; $env:EXP_CACHE="cache_nb.pkl"
..\..\.venv\Scripts\python.exe e8.py                  # 7 вариантов × 5 сидов, парный бутстреп (~2 мин)
..\..\.venv\Scripts\python.exe e9.py nb_all nb_l2 ens_nb ens_ref   # S2/S3 для кандидатов
..\..\.venv\Scripts\python.exe e10.py                 # устойчивость: 3 других разбиения и другие сиды (~3 мин)
```

v1.3 — CatBoost, ансамбль, модель новых точек (гипотезы и критерии записаны в docstring `e11.py` до запуска):

```powershell
..\..\.venv\Scripts\python.exe e11.py                                  # основное разбиение (~13 мин, CatBoost 3 сида)
$env:E11_PART="independent"; $env:IND_CAT_SEEDS="1"; ..\..\.venv\Scripts\python.exe e11.py   # 3 независимых разбиения (~10 мин)
$env:E9_PKL="e11.pkl"; $env:E9_REF="lgb"; ..\..\.venv\Scripts\python.exe e9.py cat ens route_new combo   # S2/S3
```

v1.4 — аудит, новые признаки, маскированные пары, ускорение (критерии — в docstring `e12.py`–`e15.py` до запуска):

```powershell
$env:EXP_CACHE="cache_nb.pkl"; ..\..\.venv\Scripts\python.exe a1_audit.py > ..\..\artifacts\experiments\a1_audit.txt   # аудит ошибок v1.3, без обучения
..\..\.venv\Scripts\python.exe p1_perf.py; ..\..\.venv\Scripts\python.exe p2_profile.py; ..\..\.venv\Scripts\python.exe p3_contrib.py   # производительность
..\..\.venv\Scripts\python.exe prep_v14.py          # cache_v14.pkl + masks.pkl (~5 мин)
$env:EXP_CACHE="cache_v14.pkl"
..\..\.venv\Scripts\python.exe e12.py; ..\..\.venv\Scripts\python.exe e12b.py   # шаг 1: маскированные пары, временная проверка (~4 мин)
..\..\.venv\Scripts\python.exe e13.py; ..\..\.venv\Scripts\python.exe e14.py    # шаг 2: отбор и устойчивость (~6 мин)
..\..\.venv\Scripts\python.exe a2_leak.py                                        # аудит утечек новых признаков и масок
..\..\.venv\Scripts\python.exe e15.py; ..\..\.venv\Scripts\python.exe e15_report.py   # полная проверка финалистов (~60 мин)
```

Порядок важен: e1 → e2…e7; prep_nb → e8 → e9, e10; prep_nb → e11 → e9; prep_nb → prep_v14 → e12…e15. Скрипты не меняют артефакты пайплайна и сабмит.
