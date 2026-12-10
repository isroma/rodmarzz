"""dbt build (staging, marts, data and unit tests) against the DuckDB warehouse, then the docs site."""

import json
import logging
import os
from datetime import date

from dbt.cli.main import dbtRunner

from pipeline import config

log = logging.getLogger(__name__)


def dbt_env() -> dict[str, str]:
    """Where dbt finds the warehouse and writes its artifacts."""
    return {
        "RODMARZZ_WAREHOUSE": str(config.WAREHOUSE),
        "DBT_TARGET_PATH": str(config.BUILD / "dbt" / "target"),
        "DBT_LOG_PATH": str(config.BUILD / "dbt" / "logs"),
    }


def run(as_of: date | None = None) -> None:
    """Run `dbt build`, then `dbt docs generate --static`. Raises if a model or an error-severity test fails.

    `as_of` is the date the marts are built for (the DAG's logical date); without it dbt uses today.
    """
    os.environ.update(dbt_env())
    common = ["--project-dir", str(config.DBT_DIR), "--profiles-dir", str(config.DBT_DIR)]
    if as_of:
        common += ["--vars", json.dumps({"as_of": as_of.isoformat()})]
    runner = dbtRunner()
    if not runner.invoke(["build", *common]).success:
        raise RuntimeError("dbt build failed, see build/dbt/logs/dbt.log")
    # Own target path: docs generate rewrites run_results.json, which export reads for the test counts
    docs = ["docs", "generate", "--static", "--target-path", str(config.BUILD / "dbt" / "docs"), *common]
    if not runner.invoke(docs).success:
        raise RuntimeError("dbt docs generate failed, see build/dbt/logs/dbt.log")
    log.info("dbt build passed%s", f" for {as_of}" if as_of else "")
