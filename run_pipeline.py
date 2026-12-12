"""Single command that produces artifacts/ and submission/.

Usage:
    python run_pipeline.py                      # data folder from ml/config.py (DATA)
    python run_pipeline.py --data path/to/data  # override data folder
    python run_pipeline.py --fast               # 2 seeds, no stability check (dev)
    python run_pipeline.py --model lgbm         # fallback: v1.1 production LightGBM only
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from ml import config  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser(description="RETAIL DNA pipeline")
    ap.add_argument("--data", type=Path, default=None, help="folder with the case CSV files")
    ap.add_argument("--artifacts", type=Path, default=None)
    ap.add_argument("--submission", type=Path, default=None)
    ap.add_argument("--fast", action="store_true", help="fewer seeds, skip stability check")
    ap.add_argument("--model", choices=["ensemble", "lgbm"], default=None,
                    help="ensemble (default, v1.3) or lgbm (fallback, v1.1 production model)")
    a = ap.parse_args()
    if a.model:
        config.MODEL_VARIANT = a.model
    if a.data:
        config.set_data_dir(a.data)
    from ml.pipeline import run
    run(config.DATA, a.artifacts, a.submission, fast=a.fast)


if __name__ == "__main__":
    main()
