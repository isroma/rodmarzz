"""dbt build: staging, marts and every test, against the DuckDB warehouse."""

import logging
import os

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


def run() -> None:
    """Run `dbt build`. Raises if any model or error-severity test fails; warnings pass."""
    os.environ.update(dbt_env())
    args = ["build", "--project-dir", str(config.DBT_DIR), "--profiles-dir", str(config.DBT_DIR)]
    result = dbtRunner().invoke(args)
    if not result.success:
        raise RuntimeError("dbt build failed, see build/dbt/logs/dbt.log")
    log.info("dbt build passed")
