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


def test_no_token_skips_the_calendar() -> None:
    assert extract.fetch_contributions("someone", None) == []


def test_missing_outputs_outside_a_git_repo_fails_clearly(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(config, "ROOT", tmp_path)
    with pytest.raises(RuntimeError, match="tfstate branch"):
        extract.read_terraform_outputs(tmp_path)
