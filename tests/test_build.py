"""End to end: the real pipeline into a temp dir. Needs dbt and the OpenTofu outputs (make tf-outputs)."""

import json
import os
import subprocess
import sys
from pathlib import Path

from tests.conftest import ROOT


def test_full_build(tmp_path: Path) -> None:
    env = {
        **os.environ,
        "RODMARZZ_BUILD": str(tmp_path / "build"),
        "RODMARZZ_DIST": str(tmp_path / "dist"),
        "GH_READ_TOKEN": "",
        "GITHUB_TOKEN": "",
    }
    subprocess.run([sys.executable, "-m", "pipeline", "build"], cwd=ROOT, env=env, check=True)

    dist = tmp_path / "dist"
    html = (dist / "index.html").read_text()
    run = json.loads((dist / "data" / "run.json").read_text())
    projects = json.loads((dist / "data" / "mart_projects.json").read_text())

    assert run["tests"]["failed"] == 0
    assert run["tests"]["total"] > 30
    assert f"{run['tests']['passed']} passed" in html
    for p in projects:
        assert p["project_name"] in html
    assert "github.com/isroma/badajoz-surfers" not in html  # private repo, never linked
    assert (dist / "cv.pdf").exists() and (dist / "engine.js").exists()
    assert run["tests"]["unit_tests"] >= 3
    assert "website" in (dist / "docs" / "index.html").read_text()  # dbt docs, with the exposure
