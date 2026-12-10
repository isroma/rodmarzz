# Hi, I'm Ismael 👋

Senior Data Engineer. You've probably been a row in one of my tables.

**→ [isroma.github.io/rodmarzz](https://isroma.github.io/rodmarzz/)**

That page is the output of the data pipeline in this repo. The sources are small tables about my own career, Airflow loads them into DuckDB, dbt models and tests them, and the marts get rendered into the page. The engine on the page is a drawing of the pipeline that built it.

## How it's built

```mermaid
flowchart LR
  subgraph Sources
    S1[data/*.yml<br>roles, projects, skills]
    S2[OpenTofu outputs<br>side-project repos]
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
| Sources | Hand-written YAML from my CV, OpenTofu outputs for the project repos, my GitHub contribution calendar | `data/` |
| Ingest | Full-replace loads into DuckDB `raw` | `pipeline/extract.py` |
| Staging, marts | dbt-duckdb: typing and cleaning, then the tables each card is rendered from | `dbt/models/` |
| Tests | Generic tests on every key, plus custom ones: `no_overlapping_roles`, `timeline_has_no_gaps`, `projects_are_in_terraform`, `summaries_are_short` | `dbt/` |
| Serve | Marts to JSON, Jinja to HTML, deployed to Pages | `pipeline/export.py`, `pipeline/render.py` |

The Airflow DAG (`dags/build_site.py`) runs those steps in order. In GitHub Actions it runs nightly inside the project's Docker image with `airflow dags test`, so CI exercises the real DAG. The test count on the page comes from that run.

OpenTofu (`infra/terraform/`, Terraform-compatible HCL) reads the side-project repos (read only) and manages this repo: settings, Pages, branch protection, and the issue labels behind the page's "say hi" links. It runs like it would at work: a plan is posted on every PR that touches `infra/`, and merging to `main` applies it. The state is encrypted with OpenTofu's state encryption and versioned on the [`tfstate`](../../tree/tfstate) branch, one commit per apply, next to the public-safe `outputs.json` the pipeline reads. The nightly run does a refresh-only apply, so changes to the project repos reach the page without a PR.

## Run it

Needs [uv](https://docs.astral.sh/uv/). Docker and OpenTofu are optional.

```sh
make build    # the pipeline without Airflow, about 3 seconds
make serve    # http://localhost:8000
make check    # ruff, mypy, sqlfluff, pytest
make dag      # build the image and run the Airflow DAG in it
make up       # Airflow UI on http://localhost:8080
make tf-plan  # what the next merge would apply (needs the state passphrase)
```

`make build` picks up a GitHub token from `gh auth token` for the contribution calendar. Without one, the heatmap is skipped and everything else still builds.

## Stack

Airflow 3 · dbt-core + dbt-duckdb · DuckDB · Python, Jinja · OpenTofu (GitHub provider) · Docker · GitHub Actions · uv, ruff, mypy, pytest, sqlfluff

## Elsewhere

[LinkedIn](https://www.linkedin.com/in/ismael-rodriguez-marquez/) · [Sol y Cerveza](https://isroma.github.io/sol-y-cerveza/) · [CV (PDF)](data/cv.pdf)
