import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture
def data_dir() -> Path:
    return ROOT / "data"


@pytest.fixture
def run_results(tmp_path: Path) -> Path:
    """A minimal dbt run_results.json: two models, three tests (pass, warn, fail), one unit test."""
    results = [
        {"unique_id": "model.rodmarzz.mart_cv", "status": "success", "execution_time": 0.1},
        {"unique_id": "model.rodmarzz.mart_skills", "status": "success", "execution_time": 0.2},
        {"unique_id": "test.rodmarzz.no_overlapping_roles", "status": "pass", "execution_time": 0.01},
        {"unique_id": "unit_test.rodmarzz.mart_skills.years", "status": "pass", "execution_time": 0.01},
        {"unique_id": "test.rodmarzz.timeline_has_no_gaps", "status": "warn", "execution_time": 0.01},
        {
            "unique_id": "test.rodmarzz.unique_mart_cv_company_id.abc",
            "status": "fail",
            "execution_time": 0.01,
        },
    ]
    path = tmp_path / "run_results.json"
    path.write_text(json.dumps({"results": results}))
    return path
