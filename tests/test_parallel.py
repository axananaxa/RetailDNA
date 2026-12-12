"""Process-parallel model fitting (ml/models/parallel.py): resource planning and order/identity of results."""
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from ml.models import parallel  # noqa: E402


def _square_sum(a: float, n: int) -> float:
    return float(np.sum(np.arange(n, dtype=float) ** 2) * a)


def test_plan_respects_tasks_cpu_and_env_cap(monkeypatch):
    p = parallel.plan_workers(n_tasks=3, threads_per_task=4, ram_per_task_gb=0.75)
    assert 1 <= p["workers"] <= 3
    assert p["workers"] <= max(1, parallel.usable_cpus() // 4)
    monkeypatch.setenv("RETAILDNA_MAX_WORKERS", "1")
    assert parallel.plan_workers(6, 4, 0.75)["workers"] == 1


def test_plan_limits_by_ram(monkeypatch):
    monkeypatch.setattr(parallel, "available_ram_gb", lambda: parallel.RAM_RESERVE_GB + 1.0)
    monkeypatch.setattr(parallel, "usable_cpus", lambda: 64)
    assert parallel.plan_workers(10, 4, 0.5)["workers"] == 2           # (reserve + 1 GB - reserve) // 0.5
    monkeypatch.setattr(parallel, "available_ram_gb", lambda: None)      # unknown RAM: CPU limit only
    assert parallel.plan_workers(10, 4, 0.5)["workers"] == 10


def test_resource_probes_do_not_fail():
    assert parallel.usable_cpus() >= 1
    ram = parallel.available_ram_gb()
    assert ram is None or ram > 0


def test_parallel_results_equal_sequential_and_keep_order(monkeypatch):
    tasks = [(float(a), 1000 + a) for a in range(4)]
    seq = [_square_sum(*t) for t in tasks]
    monkeypatch.setattr(parallel, "plan_workers", lambda n, t, r: {"workers": 2, "tasks": n})
    out, plan = parallel.run_tasks(_square_sum, tasks, threads_per_task=1, ram_per_task_gb=0.1)
    assert out == seq and plan["workers"] == 2
