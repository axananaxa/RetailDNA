"""Safe process-parallel execution of independent model fits (v1.4).

Used for the CatBoost fits of the ensemble (5 OOF folds + final fit): each fit is fully determined by its data and
seed, so running them in separate processes gives bitwise-identical predictions (verified in
ml/experiments/p1_perf.py) and only changes wall time.

The number of worker processes adapts to the machine:
  workers = min(tasks, usable CPUs // threads_per_task, (available RAM - reserve) // RAM per task, env cap)
CPU count respects the process affinity / container limits where the OS exposes them; available RAM is read with the
standard library only (Windows: GlobalMemoryStatusEx, Linux: /proc/meminfo + cgroup limit, macOS: vm_stat).
If RAM cannot be determined, only the CPU limit applies. ``RETAILDNA_MAX_WORKERS=1`` forces sequential execution.
Processes are started by joblib's "loky" backend (spawn semantics: works the same on Windows, macOS and Linux).
"""
from __future__ import annotations

import os
import platform
import re
import subprocess
from typing import Callable, Sequence

RAM_RESERVE_GB = 2.0          # left for the parent process and the OS


def usable_cpus() -> int:
    try:
        n = len(os.sched_getaffinity(0))          # Linux: affinity / taskset / most container runtimes
    except (AttributeError, OSError):
        n = os.cpu_count() or 1
    try:                                           # cgroup v2 CPU quota (Docker --cpus)
        with open("/sys/fs/cgroup/cpu.max") as f:
            q, p = f.read().split()[:2]
        if q != "max":
            n = min(n, max(1, int(int(q) / int(p))))
    except (OSError, ValueError):
        pass
    return max(1, n)


def available_ram_gb() -> float | None:
    system = platform.system()
    try:
        if system == "Windows":
            import ctypes

            class MEMORYSTATUSEX(ctypes.Structure):
                _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                            ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                            ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                            ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                            ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]
            st = MEMORYSTATUSEX()
            st.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(st)):
                return st.ullAvailPhys / 2 ** 30
            return None
        if system == "Linux":
            avail = None
            with open("/proc/meminfo") as f:
                for line in f:
                    if line.startswith("MemAvailable:"):
                        avail = int(line.split()[1]) / 2 ** 20
                        break
            try:                                   # cgroup v2 memory limit
                with open("/sys/fs/cgroup/memory.max") as f:
                    lim = f.read().strip()
                with open("/sys/fs/cgroup/memory.current") as f:
                    cur = int(f.read().strip())
                if lim != "max":
                    cg = (int(lim) - cur) / 2 ** 30
                    avail = cg if avail is None else min(avail, cg)
            except (OSError, ValueError):
                pass
            return avail
        if system == "Darwin":
            out = subprocess.run(["vm_stat"], capture_output=True, text=True, timeout=5).stdout
            page = int(re.search(r"page size of (\d+)", out).group(1))
            pages = sum(int(re.search(rf"{k}:\s+(\d+)", out).group(1))
                        for k in ("Pages free", "Pages inactive", "Pages speculative") if re.search(rf"{k}:\s+(\d+)", out))
            return pages * page / 2 ** 30
    except Exception:                              # never fail the pipeline because of a resource probe
        return None
    return None


def plan_workers(n_tasks: int, threads_per_task: int, ram_per_task_gb: float) -> dict:
    cpus = usable_cpus()
    by_cpu = max(1, cpus // max(1, threads_per_task))
    ram = available_ram_gb()
    by_ram = by_cpu if ram is None else max(1, int((ram - RAM_RESERVE_GB) // ram_per_task_gb))
    cap = int(os.environ.get("RETAILDNA_MAX_WORKERS", "0") or 0)
    n = min(n_tasks, by_cpu, by_ram, cap if cap > 0 else n_tasks)
    return {"workers": max(1, n), "cpus": cpus, "ram_available_gb": None if ram is None else round(ram, 1),
            "by_cpu": by_cpu, "by_ram": by_ram, "tasks": n_tasks}


def run_tasks(fn: Callable, tasks: Sequence[tuple], threads_per_task: int, ram_per_task_gb: float) -> tuple[list, dict]:
    """fn(*task) for every task, in worker processes when resources allow; results in task order."""
    plan = plan_workers(len(tasks), threads_per_task, ram_per_task_gb)
    if plan["workers"] <= 1 or len(tasks) <= 1:
        return [fn(*t) for t in tasks], plan
    from joblib import Parallel, delayed           # joblib ships with scikit-learn
    try:
        out = Parallel(n_jobs=plan["workers"], backend="loky")(delayed(fn)(*t) for t in tasks)
    except Exception as e:                         # e.g. process creation refused: fall back to sequential
        plan["fallback"] = f"sequential ({type(e).__name__})"
        out = [fn(*t) for t in tasks]
    return list(out), plan
