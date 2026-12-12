"""Backend settings (env-overridable)."""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
ARTIFACTS = Path(os.environ.get("RETAILDNA_ARTIFACTS", ROOT / "artifacts"))
PRODUCT_NAME = os.environ.get("RETAILDNA_PRODUCT_NAME", "RETAIL DNA")
TAGLINE = os.environ.get("RETAILDNA_TAGLINE", "Интеллект дистрибуции: что, куда и сколько ставить")
VERSION = "1.0.0"
CORS_ORIGINS = os.environ.get("RETAILDNA_CORS", "http://127.0.0.1:5173,http://localhost:5173").split(",")
