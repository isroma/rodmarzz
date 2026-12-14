"""Sources -> DuckDB raw. Every load is a full replace, so reruns give the same tables."""

import json
import logging
import os
import re
import subprocess
import urllib.request
from datetime import UTC, datetime
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

import duckdb
import yaml

from pipeline import config

log = logging.getLogger(__name__)

Row = dict[str, Any]

# Seed tables: file stem -> raw table name. role_technologies and profile need reshaping first.
SEEDS = [
    "companies",
    "roles",
    "achievements",
    "technologies",
    "role_technologies",
    "projects",
    "principles",
    "after_hours",
    "education",
    "extras",
    "profile",
]


def read_seed(name: str, data_dir: Path = config.DATA) -> list[Row]:
    """Read a YAML seed into rows. `_row` keeps the file order, which the cards rely on."""
    doc = yaml.safe_load((data_dir / f"{name}.yml").read_text(encoding="utf-8"))
    if name == "role_technologies":
        rows: list[Row] = [{"role_id": r, "tech": t} for r, techs in doc.items() for t in techs]
    elif name == "profile":
        links = doc.pop("links", {})
        rows = [{**doc, **{f"{k}_url": v for k, v in links.items()}}]
    else:
        rows = list(doc)
    return [{**r, "_row": i} for i, r in enumerate(rows, start=1)]


def fetch_terraform_outputs(path: Path) -> None:
    """On a fresh clone outputs.json isn't there yet: take it from the tfstate branch, as CI does."""
    log.info("No %s, fetching it from the tfstate branch", path)
    git = ["git", "-C", str(config.ROOT)]
    try:
        subprocess.run([*git, "fetch", "-q", "origin", "tfstate"], check=True)
        out = subprocess.run([*git, "show", "FETCH_HEAD:outputs.json"], check=True, capture_output=True)
    except (FileNotFoundError, subprocess.CalledProcessError) as e:
        raise RuntimeError(f"{path} is missing and the tfstate branch can't be read: {e}") from e
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(out.stdout)


def read_terraform_outputs(data_dir: Path = config.DATA) -> dict[str, list[Row]]:
    """OpenTofu outputs as raw tables, from the tfstate branch (fetched on first run)."""
    path = data_dir / "terraform" / "outputs.json"
    if not path.exists():
        fetch_terraform_outputs(path)
    out = json.loads(path.read_text(encoding="utf-8"))
    labels = [{"label": k, **v, "issues_url": out["issues_url"]} for k, v in out["say_hi_labels"].items()]
    return {"github_repos": list(out["projects"].values()), "say_hi_labels": labels}


CALENDAR_URL = "https://github.com/users/{login}/contributions"


class _CalendarParser(HTMLParser):
    """Day cells carry the date and an id; the tooltip pointing at that id carries the count."""

    def __init__(self) -> None:
        super().__init__()
        self.dates: dict[str, str] = {}  # cell id -> yyyy-mm-dd
        self.labels: dict[str, str] = {}  # cell id -> "3 contributions on December 9th."
        self._tooltip_for: str | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = dict(attrs)
        if tag == "td" and a.get("data-date") and a.get("id"):
            self.dates[a["id"] or ""] = a["data-date"] or ""
        elif tag == "tool-tip":
            self._tooltip_for = a.get("for")

    def handle_data(self, data: str) -> None:
        if self._tooltip_for:
            self.labels[self._tooltip_for] = data

    def handle_endtag(self, tag: str) -> None:
        if tag == "tool-tip":
            self._tooltip_for = None


def parse_calendar(html: str) -> list[Row]:
    """Daily counts from the public contributions page: what the profile shows, private work as counts."""
    parser = _CalendarParser()
    parser.feed(html)
    rows = []
    for cell, day in parser.dates.items():
        label = parser.labels.get(cell, "")
        match = re.match(r"(No|\d+) contributions? on ", label)
        if not match:
            raise RuntimeError(f"Unexpected contribution label for {day}: {label!r}")
        count = 0 if match[1] == "No" else int(match[1])
        rows.append({"contribution_date": day, "contribution_count": count})
    if not rows:
        raise RuntimeError("No days found on the contributions page; has GitHub changed its HTML?")
    return sorted(rows, key=lambda r: r["contribution_date"])


def fetch_contributions(login: str) -> list[Row]:
    """The public contribution calendar. No token: it's the same page an anonymous visitor gets."""
    if os.environ.get("RODMARZZ_OFFLINE"):
        log.warning("RODMARZZ_OFFLINE is set: skipping the contribution calendar")
        return []
    url = CALENDAR_URL.format(login=login)
    req = urllib.request.Request(url, headers={"User-Agent": "rodmarzz-pipeline"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return parse_calendar(resp.read().decode("utf-8"))


def load_table(con: duckdb.DuckDBPyConnection, table: str, rows: list[Row], source: str) -> int:
    """Replace raw.<table> with the rows, via a JSONL file so DuckDB infers the types (lists included)."""
    path = config.BUILD / "raw" / f"{table}.jsonl"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    con.execute(
        f"create or replace table raw.{table} as select *, ? as _source, ? as _loaded_at"
        " from read_json(?, format = 'newline_delimited')",
        [source, datetime.now(UTC), str(path)],
    )
    return len(rows)


def load_contributions(con: duckdb.DuckDBPyConnection, rows: list[Row]) -> int:
    """The calendar can be empty (RODMARZZ_OFFLINE), so the table is typed up front."""
    con.execute(
        "create or replace table raw.github_contributions"
        " (contribution_date date, contribution_count integer, _source varchar, _loaded_at timestamptz)"
    )
    if rows:
        con.executemany(
            "insert into raw.github_contributions"
            " values (?, ?, 'github.com/users/<login>/contributions', now())",
            [[r["contribution_date"], r["contribution_count"]] for r in rows],
        )
    return len(rows)


def run() -> dict[str, int]:
    """Load every source into raw. Returns row counts per table."""
    started_at = datetime.now(UTC)
    config.BUILD.mkdir(parents=True, exist_ok=True)
    counts: dict[str, int] = {}
    with duckdb.connect(str(config.WAREHOUSE)) as con:
        con.execute("create schema if not exists raw")
        for name in SEEDS:
            counts[name] = load_table(con, name, read_seed(name), f"data/{name}.yml")
        for table, rows in read_terraform_outputs().items():
            counts[table] = load_table(con, table, rows, "data/terraform/outputs.json")
        login = read_seed("profile")[0]["github_login"]
        counts["github_contributions"] = load_contributions(con, fetch_contributions(login))
    (config.BUILD / "extract.json").write_text(
        json.dumps({"started_at": started_at.isoformat(), "rows": counts}, indent=2), encoding="utf-8"
    )
    log.info("Loaded raw tables: %s", counts)
    return counts
