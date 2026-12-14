from typing import Any

from pipeline import render


def tables() -> dict[str, list[dict[str, Any]]]:
    return {
        "mart_activity": [{"intensity": 0}, {"intensity": 4}],
        "mart_cv": [{"company_id": "pepsico"}],
        "mart_skills": [{"tech": "dbt", "is_current": True}, {"tech": "hive", "is_current": False}],
        "mart_projects": [{"project_id": "sol_y_cerveza"}],
        "stg_say_hi_labels": [{"label": "hire-me"}],
    }


def test_engine_data_is_built_from_the_marts() -> None:
    run = {"tests": {"passed": 40, "total": 41, "names": ["no_overlapping_roles"]}}
    data = render.engine_data(tables(), run)
    assert data["activity"] == [0, 4]
    assert data["chips"]["ingest"] == ["dbt"]
    assert data["chips"]["tests"][:2] == ["40/41 ✓", "no_overlapping_roles ✓"]
    assert "sol_y_cerveza" in data["chips"]["marts"]


def test_serve_chips_link_to_email_and_linkedin() -> None:
    t = tables()
    t["mart_profile"] = [{"email_url": "mailto:me@x.io", "linkedin_url": "https://linkedin.com/in/me"}]
    links = render.engine_data(t, {"tests": {"passed": 1, "total": 1, "names": []}})["links"]["serve"]
    assert links == {
        "hire-me": {"href": "mailto:me@x.io?subject=Hire%20me"},
        "linkedin": {"href": "https://linkedin.com/in/me"},
    }


def test_ingest_chips_are_the_featured_skills_in_rank_order() -> None:
    skills = [
        {"tech": "git", "label": "Git", "is_current": True, "featured": None},
        {"tech": "sql", "label": "SQL", "is_current": True, "featured": 2},
        {"tech": "dbt", "label": "dbt", "is_current": True, "featured": 1},
    ]
    assert render.featured_skills(skills) == ["dbt", "SQL"]


def test_only_projects_with_a_url_get_a_chip_link() -> None:
    t = tables()
    t["mart_projects"] = [
        {"project_id": "site", "homepage_url": "https://x.io/", "repo_url": "https://github.com/x/site"},
        {"project_id": "code", "homepage_url": None, "repo_url": "https://github.com/x/code"},
        {"project_id": "private", "homepage_url": None, "repo_url": None},
    ]
    links = render.engine_data(t, {"tests": {"passed": 1, "total": 1, "names": []}})["links"]["marts"]
    assert links == {"site": {"href": "https://x.io/"}, "code": {"href": "https://github.com/x/code"}}
