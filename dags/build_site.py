"""build_site: the pipeline that builds https://isroma.github.io/rodmarzz/.

extract (seeds, Terraform outputs, GitHub calendar -> DuckDB raw)
  -> dbt build (staging, marts, tests)
  -> export (marts -> JSON + run.json)
  -> render (Jinja -> dist/index.html)

Runs nightly in GitHub Actions via `airflow dags test`, and locally in Docker Compose.
"""

import pendulum
from airflow.sdk import dag, task


@dag(
    schedule="@daily",
    start_date=pendulum.datetime(2026, 12, 1, tz="Europe/Madrid"),
    catchup=False,
    max_active_runs=1,
    tags=["site", "dbt", "duckdb"],
    doc_md=__doc__,
)
def build_site() -> None:
    @task(retries=3, retry_delay=pendulum.duration(seconds=30))  # the only step with a network call
    def extract() -> dict[str, int]:
        from pipeline import extract

        return extract.run()

    @task
    def dbt_build(logical_date: pendulum.DateTime | None = None) -> None:
        from pipeline import transform

        transform.run(as_of=logical_date.date() if logical_date else None)

    @task
    def export() -> dict[str, int]:
        import os

        from pipeline import export

        os.environ["RODMARZZ_ORCHESTRATOR"] = "airflow"  # recorded in run.json and shown on the page
        tests = export.run()["tests"]
        return {k: tests[k] for k in ("total", "passed", "warned", "failed")}

    @task
    def render() -> None:
        from pipeline import render

        render.run()

    extract() >> dbt_build() >> export() >> render()


build_site()
