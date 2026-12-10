# Hi, I'm Ismael 👋

Senior Data Engineer. You've probably been a row in one of my tables.

**→ [isroma.github.io/rodmarzz](https://isroma.github.io/rodmarzz/)**

That page is the output of the data pipeline in this repo. The sources are small tables about my own career, Airflow loads them into DuckDB, dbt models and tests them, and the marts get rendered into the page. The engine on the page is a drawing of the pipeline that built it.

## How it's built

```mermaid
flowchart LR
  subgraph Sources
    S1[data/*.yml<br>roles, projects, skills]
    S2[Terraform outputs<br>side-project repos]
    S3[GitHub calendar<br>contributions per day]
  end
  S1 & S2 & S3 --> I[extract<br>DuckDB raw]
  I --> D[dbt build<br>staging, marts, tests]
  D --> E[export<br>JSON + run.json]
  E --> R[render<br>Jinja to HTML]
  R --> P[GitHub Pages]
```

| Step | What runs | Where |
|---|---|---|
| Sources | Hand-written YAML from my CV, Terraform outputs for the project repos, my GitHub contribution calendar | `data/` |
| Ingest | Full-replace loads into DuckDB `raw` | `pipeline/extract.py` |
| Staging, marts | dbt-duckdb: typing and cleaning, then the tables each card is rendered from | `dbt/models/` |
| Tests | Generic tests on every key, plus custom ones: `no_overlapping_roles`, `timeline_has_no_gaps`, `projects_are_in_terraform`, `summaries_are_short` | `dbt/` |
| Serve | Marts to JSON, Jinja to HTML, deployed to Pages | `pipeline/export.py`, `pipeline/render.py` |

The Airflow DAG (`dags/build_site.py`) runs those steps in order. In GitHub Actions it runs nightly inside the project's Docker image with `airflow dags test`, so CI exercises the real DAG. The test count on the page comes from that run.

Terraform (`infra/terraform/`) reads the side-project repos (read only) and manages this repo: settings, Pages, branch protection, and the issue labels behind the page's "say hi" links. State is local, so applies run from my laptop and the outputs are committed to `data/terraform/outputs.json` for the pipeline to read.

## Run it

Needs [uv](https://docs.astral.sh/uv/). Docker and Terraform are optional.

```sh
make build    # the pipeline without Airflow, about 3 seconds
make serve    # http://localhost:8000
make check    # ruff, mypy, sqlfluff, pytest
make dag      # build the image and run the Airflow DAG in it
make up       # Airflow UI on http://localhost:8080
```

`make build` picks up a GitHub token from `gh auth token` for the contribution calendar. Without one, the heatmap is skipped and everything else still builds.

## Stack

Airflow 3 · dbt-core + dbt-duckdb · DuckDB · Python, Jinja · Terraform (GitHub provider) · Docker · GitHub Actions · uv, ruff, mypy, pytest, sqlfluff

## Elsewhere

[LinkedIn](https://www.linkedin.com/in/ismael-rodriguez-marquez/) · [Sol y Cerveza](https://isroma.github.io/sol-y-cerveza/) · [CV (PDF)](data/cv.pdf)
