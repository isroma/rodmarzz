"""dist/data/*.json -> dist/index.html. Cards are rendered at build time; the engine only animates."""

import json
import logging
import shutil
from typing import Any

from jinja2 import Environment, FileSystemLoader, StrictUndefined, select_autoescape

from pipeline import config

log = logging.getLogger(__name__)

Tables = dict[str, list[dict[str, Any]]]


def load_tables() -> tuple[Tables, dict[str, Any]]:
    data = config.DIST / "data"
    tables = {
        p.stem: json.loads(p.read_text(encoding="utf-8")) for p in data.glob("*.json") if p.stem != "run"
    }
    run = json.loads((data / "run.json").read_text(encoding="utf-8"))
    return tables, run


def featured_skills(skills: list[dict[str, Any]]) -> list[str]:
    """Chips that fly out of Ingest: the featured ones by rank, else the five longest-used current ones."""
    featured = sorted((s for s in skills if s.get("featured")), key=lambda s: s["featured"])
    picked = featured or [s for s in skills if s["is_current"]][:5]
    return [s.get("label") or s["tech"] for s in picked]


def engine_data(t: Tables, run: dict[str, Any]) -> dict[str, Any]:
    """What engine.js needs: particle chips per machine, the Tests tag, the heatmap floor."""
    tests = run["tests"]
    featured = [n for n in ("no_overlapping_roles", "timeline_has_no_gaps") if n in tests["names"]]
    profile = (t.get("mart_profile") or [{}])[0]
    return {
        "activity": [w["intensity"] for w in t["mart_activity"]],
        "chips": {
            "sources": ["cv.pdf", *[r["company_id"] for r in t["mart_cv"]], "final_v2(3).xlsx"],
            "ingest": featured_skills(t["mart_skills"]),
            "staging": ["cast()", "dedup", "trim()", "coalesce()", "qualify"],
            "tests": [
                f"{tests['passed']}/{tests['total']} ✓",
                *[f"{n} ✓" for n in featured],
                "unique ✓",
                "not_null ✓",
            ],
            "marts": [p["project_id"] for p in t["mart_projects"]] + ["mart_projects"],
            "serve": ["200 OK", "hire-me", "say hi", "select *", "linkedin"],
        },
        # Chips that do something, per machine and label. Only these are orange.
        "links": {
            "sources": {"cv.pdf": {"href": "cv.pdf", "download": "Ismael_Rodriguez_CV.pdf"}},
            "serve": {
                label: {"href": href}
                for label, href in (
                    ("hire-me", profile.get("email_url") and profile["email_url"] + "?subject=Hire%20me"),
                    ("linkedin", profile.get("linkedin_url")),
                )
                if href
            },
            "marts": {
                p["project_id"]: {"href": p.get("homepage_url") or p.get("repo_url")}
                for p in t["mart_projects"]
                if p.get("homepage_url") or p.get("repo_url")
            },
        },
    }


def context(t: Tables, run: dict[str, Any]) -> dict[str, Any]:
    return {
        "profile": t["mart_profile"][0],
        "cv": t["mart_cv"],
        "education": t["stg_education"],
        "skills": t["mart_skills"],
        "activity": t["mart_activity"],
        "principles": t["stg_principles"],
        "after_hours": t["stg_after_hours"],
        "projects": t["mart_projects"],
        "labels": t["stg_say_hi_labels"],
        "run": run,
        "engine_data": engine_data(t, run),
    }


def run() -> None:
    """Render index.html and copy the static assets, the CV and the dbt docs next to it."""
    tables, run_info = load_tables()
    env = Environment(
        loader=FileSystemLoader(config.SITE / "templates"),
        autoescape=select_autoescape(["html", "j2"]),
        undefined=StrictUndefined,
        trim_blocks=False,
    )
    html = env.get_template("index.html.j2").render(**context(tables, run_info))
    (config.DIST / "index.html").write_text(html, encoding="utf-8")
    for f in (config.SITE / "static").iterdir():
        shutil.copy2(f, config.DIST / f.name)
    shutil.copy2(config.DATA / "cv.pdf", config.DIST / "cv.pdf")
    docs = config.DIST / "docs"
    docs.mkdir(exist_ok=True)
    shutil.copy2(config.BUILD / "dbt" / "docs" / "static_index.html", docs / "index.html")
    (config.DIST / ".nojekyll").touch()
    log.info("Rendered %s", config.DIST / "index.html")
