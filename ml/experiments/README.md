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
Порядок важен: e1 → e2…e7. Скрипты не меняют артефакты пайплайна и сабмит.
