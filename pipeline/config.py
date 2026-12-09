"""Paths shared by every step. Everything lands under build/ and dist/, both gitignored."""

import os
from pathlib import Path

ROOT = Path(os.environ.get("RODMARZZ_ROOT", Path(__file__).resolve().parent.parent))
DATA = ROOT / "data"
DBT_DIR = ROOT / "dbt"
SITE = ROOT / "site"
BUILD = Path(os.environ.get("RODMARZZ_BUILD", ROOT / "build"))
DIST = Path(os.environ.get("RODMARZZ_DIST", ROOT / "dist"))
WAREHOUSE = BUILD / "warehouse.duckdb"
