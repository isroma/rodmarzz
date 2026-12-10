from pathlib import Path

import pytest

from pipeline import config, extract

FIXTURES = Path(__file__).parent / "fixtures"


def test_role_technologies_are_flattened(data_dir: Path) -> None:
    rows = extract.read_seed("role_technologies", data_dir)
    assert {"role_id": "pepsico_sde", "tech": "dbt"} in [{k: r[k] for k in ("role_id", "tech")} for r in rows]


def test_profile_links_become_columns(data_dir: Path) -> None:
    [profile] = extract.read_seed("profile", data_dir)
    assert profile["linkedin_url"].startswith("https://www.linkedin.com/")
    assert "links" not in profile


def test_seed_rows_keep_file_order(data_dir: Path) -> None:
    rows = extract.read_seed("principles", data_dir)
    assert [r["_row"] for r in rows] == list(range(1, len(rows) + 1))


def test_private_repos_have_no_links(tmp_path: Path) -> None:
    (tmp_path / "terraform").mkdir()
    (tmp_path / "terraform" / "outputs.json").write_text((FIXTURES / "terraform_outputs.json").read_text())
    repos = extract.read_terraform_outputs(tmp_path)["github_repos"]
    private = [r for r in repos if r["visibility"] == "private"]
    assert private, "expected at least one private repo in the fixture data"
    assert all(r["html_url"] is None and r["homepage"] is None for r in private)


def test_calendar_counts_are_joined_to_dates_by_cell_id() -> None:
    # Tooltips have no year: the same day last year (17) and this year (26) must not mix
    rows = extract.parse_calendar((FIXTURES / "contributions.html").read_text())
    assert [(r["contribution_date"], r["contribution_count"]) for r in rows] == [
        ("2025-12-09", 17),
        ("2026-12-09", 26),
        ("2026-12-10", 0),
        ("2026-12-11", 1),
    ]


def test_calendar_without_days_fails_loudly() -> None:
    with pytest.raises(RuntimeError, match="changed its HTML"):
        extract.parse_calendar("<html><body>GitHub redesign</body></html>")


def test_offline_skips_the_calendar(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RODMARZZ_OFFLINE", "1")
    assert extract.fetch_contributions("someone") == []


def test_missing_outputs_outside_a_git_repo_fails_clearly(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(config, "ROOT", tmp_path)
    with pytest.raises(RuntimeError, match="tfstate branch"):
        extract.read_terraform_outputs(tmp_path)
