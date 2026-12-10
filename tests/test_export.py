from pathlib import Path

from pipeline import export


def test_test_summary_counts_outcomes(run_results: Path) -> None:
    summary = export.test_summary(run_results)
    assert (summary["total"], summary["passed"], summary["warned"], summary["failed"]) == (3, 1, 1, 1)
    assert summary["models"] == 2
    assert summary["unit_tests"] == 1
    assert "no_overlapping_roles" in summary["names"]
