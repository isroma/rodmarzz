# rodmarzz

A small data pipeline whose output is a website: [isroma.github.io/rodmarzz](https://isroma.github.io/rodmarzz/).

The sources are hand-written tables about my career and side projects. Airflow loads them into DuckDB, dbt models and tests them, and the marts are rendered into a static page and deployed to GitHub Pages every night. The engine drawn on the page is this pipeline.

```mermaid
flowchart LR
  S1[data/*.yml] --> X[extract<br>DuckDB raw]
  S2[OpenTofu outputs<br>project repos] --> X
  S3[GitHub calendar<br>contributions per day] --> X
  X --> D[dbt build<br>staging, marts, tests]
  D --> E[export<br>JSON + run.json]
  E --> R[render<br>Jinja to HTML]
  R --> P[GitHub Pages]
```

## Worth a look

- [`mart_skills.sql`](dbt/models/marts/mart_skills.sql): years per technology are derived from role dates, not typed in, and only safe because `no_overlapping_roles` proves the roles never overlap.
- [`dbt/tests/`](dbt/tests/): data tests applied to a career, e.g. [`timeline_has_no_gaps`](dbt/tests/timeline_has_no_gaps.sql) is a missing-date check on my own CV.
- [dbt docs](https://isroma.github.io/rodmarzz/docs/): the lineage graph, from the YAML sources to the `website` exposure the page is rendered from.
- [`_unit_tests.yml`](dbt/models/marts/_unit_tests.yml): dbt unit tests on fixed inputs for the mart logic (tenure, years per technology, heatmap buckets).
- [`run.json`](https://isroma.github.io/rodmarzz/data/run.json): every deploy publishes what ran, row counts and test results, and the page shows them.
- [`infra.yml`](.github/workflows/infra.yml): OpenTofu state encrypted and versioned on a branch, plan on the PR, apply on merge.

## Pipeline

| Step | Code | What happens |
|---|---|---|
| Sources | `data/` | YAML tables (roles, companies, technologies, projects), OpenTofu outputs for the project repos, the GitHub contribution calendar |
| Extract | `pipeline/extract.py` | Full-replace loads into DuckDB `raw`, so reruns give the same tables |
| Transform | `dbt/` | Staging views, then the marts each card is rendered from, e.g. years per technology derived from role dates |
| Test | `dbt/tests/`, `dbt/macros/` | Generic tests on every key plus custom ones: `no_overlapping_roles`, `timeline_has_no_gaps`, `projects_are_in_terraform`, `summaries_are_short`. Unit tests in `_unit_tests.yml` check the mart SQL on fixed inputs |
| Export | `pipeline/export.py` | The models the `website` exposure lists to `dist/data/*.json`, plus `run.json` with row counts and test results |
| Render | `pipeline/render.py`, `site/` | Jinja renders the cards at build time; `engine.js` only animates |

`dags/build_site.py` runs these as an Airflow 3 TaskFlow DAG. A failing error-severity test fails the run and nothing is deployed.

## Infra

`infra/terraform/` is OpenTofu with the GitHub provider. It manages this repo (settings, Pages, branch protection, the issue labels behind the page's "say hi" links) and reads the project repos without changing them. State is encrypted with OpenTofu state encryption and versioned on the [`tfstate`](../../tree/tfstate) branch, one commit per apply, next to the `outputs.json` the pipeline reads.

Two fine-grained tokens keep it least privilege: `GH_TF_TOKEN` writes this repo only, `GH_READ_TOKEN` reads the project repos only.

## CI/CD

| Workflow | When | What |
|---|---|---|
| `ci.yml` | PR | ruff, mypy, sqlfluff, pytest, build the site (uploaded as a preview), build the image and run the DAG in it |
| `infra.yml` | PR touching `infra/` | fmt, validate, tflint, plan posted as a PR comment |
| `deploy.yml` | merge to `main`, nightly, manual | OpenTofu apply (refresh only at night), then the DAG in the image, deploy to Pages, image to GHCR |
| `tokens.yml` | weekly | Opens an issue 30 days before a token expires |

## Run it

Needs [uv](https://docs.astral.sh/uv/) and a clone of the repo.

```sh
uv run python -m pipeline serve   # build the site, then http://localhost:8000
```

The first run fetches the OpenTofu outputs from the `tfstate` branch. The heatmap uses `gh auth token` if the GitHub CLI is logged in, and is skipped otherwise.

### Develop

Shortcuts in the `Makefile`. Docker and OpenTofu are only needed for the last three.

```sh
make build    # the pipeline without Airflow, a few seconds
make serve    # http://localhost:8000
make check    # ruff, mypy, sqlfluff, pytest
make dag      # build the image and run the Airflow DAG in it
make up       # Airflow UI on http://localhost:8080
make tf-plan  # what the next merge would apply (state passphrase from the macOS Keychain)
```

## License

Code under [MIT](LICENSE). The career content in `data/` is mine, all rights reserved.
