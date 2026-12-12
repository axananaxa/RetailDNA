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

Порядок важен: e1 → e2…e7; prep_nb → e8 → e9, e10. Скрипты не меняют артефакты пайплайна и сабмит.
