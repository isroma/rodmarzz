"""Sources -> DuckDB raw. Every load is a full replace, so reruns give the same tables."""

import json
import logging
import os
import subprocess
import urllib.request
from datetime import UTC, datetime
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
    "education",
    "extras",
    "profile",
]

CONTRIBUTIONS_QUERY = """
query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
    }
  }
}
"""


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


def gh_token() -> str | None:
    """The GitHub CLI's token, if it's installed and logged in. Enough for the contribution calendar."""
    try:
        out = subprocess.run(["gh", "auth", "token"], capture_output=True, text=True)
    except FileNotFoundError:
        return None
    return out.stdout.strip() or None


def fetch_contributions(login: str, token: str | None) -> list[Row]:
    """Daily contribution counts from GitHub's calendar. Counts only: no repo names, no org data."""
    if not token:
        log.warning("No GitHub token: skipping the contribution calendar")
        return []
    body = json.dumps({"query": CONTRIBUTIONS_QUERY, "variables": {"login": login}}).encode()
    req = urllib.request.Request(
        "https://api.github.com/graphql",
        data=body,
        headers={"Authorization": f"bearer {token}", "User-Agent": "rodmarzz-pipeline"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.load(resp)
    if "errors" in payload:
        raise RuntimeError(f"GitHub GraphQL error: {payload['errors']}")
    weeks = payload["data"]["user"]["contributionsCollection"]["contributionCalendar"]["weeks"]
    return [
        {"contribution_date": d["date"], "contribution_count": d["contributionCount"]}
        for w in weeks
        for d in w["contributionDays"]
    ]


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
    """The calendar can be empty (no token locally), so the table is typed up front."""
    con.execute(
        "create or replace table raw.github_contributions"
        " (contribution_date date, contribution_count integer, _source varchar, _loaded_at timestamptz)"
    )
    if rows:
        con.executemany(
            "insert into raw.github_contributions values (?, ?, 'api.github.com/graphql', now())",
            [[r["contribution_date"], r["contribution_count"]] for r in rows],
        )
    return len(rows)


def run(token: str | None = None) -> dict[str, int]:
    """Load every source into raw. Returns row counts per table."""
    token = token or os.environ.get("GH_READ_TOKEN") or os.environ.get("GITHUB_TOKEN") or gh_token()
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
        counts["github_contributions"] = load_contributions(con, fetch_contributions(login, token))
    (config.BUILD / "extract.json").write_text(
        json.dumps({"started_at": started_at.isoformat(), "rows": counts}, indent=2), encoding="utf-8"
    )
    log.info("Loaded raw tables: %s", counts)
    return counts
