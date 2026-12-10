"""Marts -> dist/data/*.json, plus run.json: what ran, when, and how the tests went."""

import json
import logging
import os
import subprocess
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import duckdb

from pipeline import config

log = logging.getLogger(__name__)

EXPOSURE = "exposure.rodmarzz.website"


def _json_default(value: object) -> str:
    if isinstance(value, date | datetime):
        return value.isoformat()
    raise TypeError(f"Not JSON serialisable: {type(value)}")


def query(con: duckdb.DuckDBPyConnection, sql: str) -> list[dict[str, Any]]:
    cur = con.execute(sql)
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, row, strict=True)) for row in cur.fetchall()]


def exposed_models(manifest: Path) -> dict[str, str]:
    """The models the website exposure depends on, as {name: schema}. dbt/models/exposures.yml is the list."""
    doc = json.loads(manifest.read_text(encoding="utf-8"))
    nodes = [doc["nodes"][n] for n in doc["exposures"][EXPOSURE]["depends_on"]["nodes"]]
    return {n["name"]: n["schema"] for n in nodes}


def read_tables() -> dict[str, list[dict[str, Any]]]:
    """Every table the page is rendered from, keyed by model name."""
    models = exposed_models(config.BUILD / "dbt" / "target" / "manifest.json")
    with duckdb.connect(str(config.WAREHOUSE)) as con:
        tables = {m: query(con, f"select * from {schema}.{m}") for m, schema in models.items()}
    for rows in tables.values():
        if rows and "sort_order" in rows[0]:
            rows.sort(key=lambda r: r["sort_order"])
    return tables


def test_summary(run_results: Path) -> dict[str, Any]:
    """Count dbt test outcomes from run_results.json."""
    results = json.loads(run_results.read_text(encoding="utf-8"))["results"]
    tests = [r for r in results if r["unique_id"].startswith("test.")]
    unit_tests = [r for r in results if r["unique_id"].startswith("unit_test.")]
    by_status: dict[str, int] = {}
    for t in tests:
        by_status[t["status"]] = by_status.get(t["status"], 0) + 1
    models = [r for r in results if r["unique_id"].startswith("model.")]
    return {
        "total": len(tests),
        "passed": by_status.get("pass", 0),
        "warned": by_status.get("warn", 0),
        "failed": by_status.get("fail", 0) + by_status.get("error", 0),
        "names": sorted(t["unique_id"].split(".")[2] for t in tests),
        "unit_tests": len(unit_tests),
        "models": len(models),
        "dbt_seconds": round(sum(r["execution_time"] for r in results), 2),
    }


def commit_sha() -> str:
    if sha := os.environ.get("GITHUB_SHA"):
        return sha
    try:
        out = subprocess.run(["git", "rev-parse", "HEAD"], cwd=config.ROOT, capture_output=True, text=True)
        return out.stdout.strip() or "local"
    except FileNotFoundError:
        return "local"


def run_info(tables: dict[str, list[dict[str, Any]]]) -> dict[str, Any]:
    extract = json.loads((config.BUILD / "extract.json").read_text(encoding="utf-8"))
    started = datetime.fromisoformat(extract["started_at"])
    finished = datetime.now(UTC)
    gh_run = os.environ.get("GITHUB_RUN_ID")
    run_url = (
        f"{os.environ['GITHUB_SERVER_URL']}/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{gh_run}"
        if gh_run
        else None
    )
    return {
        "run_id": gh_run or f"local-{started:%Y%m%dT%H%M%S}",
        "run_url": run_url,
        "orchestrator": os.environ.get("RODMARZZ_ORCHESTRATOR", "make"),
        "commit": commit_sha(),
        "started_at": started.isoformat(timespec="seconds"),
        "finished_at": finished.isoformat(timespec="seconds"),
        "duration_seconds": round((finished - started).total_seconds(), 1),
        "raw_rows": extract["rows"],
        "mart_rows": {m: len(rows) for m, rows in tables.items() if m.startswith("mart_")},
        "tests": test_summary(config.BUILD / "dbt" / "target" / "run_results.json"),
    }


def run() -> dict[str, Any]:
    """Write the marts and run.json to dist/data/. Returns run.json's content."""
    out = config.DIST / "data"
    out.mkdir(parents=True, exist_ok=True)
    tables = read_tables()
    for name, rows in tables.items():
        (out / f"{name}.json").write_text(
            json.dumps(rows, default=_json_default, ensure_ascii=False, indent=2)
        )
    info = run_info(tables)
    (out / "run.json").write_text(json.dumps(info, ensure_ascii=False, indent=2))
    log.info(
        "Exported %d tables, tests %s/%s passed", len(tables), info["tests"]["passed"], info["tests"]["total"]
    )
    return info
