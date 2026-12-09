# syntax=docker/dockerfile:1.7
# One image for the whole pipeline: Airflow + dbt + DuckDB + the renderer.
# Used locally (compose.yml), in CI (`airflow dags test`) and published to GHCR.

ARG PYTHON_IMAGE=python:3.12.13-slim-bookworm

FROM ghcr.io/astral-sh/uv:0.11.14 AS uv

# ---- builder: resolve and install dependencies from the lockfile ----
FROM ${PYTHON_IMAGE} AS builder
COPY --from=uv /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/opt/venv UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY pyproject.toml uv.lock .python-version ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-dev --group airflow --no-install-project

# ---- runtime: venv + project code, non-root ----
FROM ${PYTHON_IMAGE} AS runtime
RUN useradd --create-home --uid 50000 app
COPY --from=builder /opt/venv /opt/venv
ENV PATH=/opt/venv/bin:$PATH \
    PYTHONPATH=/app \
    PYTHONUNBUFFERED=1 \
    RODMARZZ_ROOT=/app \
    RODMARZZ_BUILD=/tmp/rodmarzz/build \
    RODMARZZ_DIST=/app/dist \
    AIRFLOW_HOME=/tmp/rodmarzz/airflow \
    AIRFLOW__CORE__DAGS_FOLDER=/app/dags \
    AIRFLOW__CORE__LOAD_EXAMPLES=False \
    AIRFLOW__CORE__SIMPLE_AUTH_MANAGER_ALL_ADMINS=True
WORKDIR /app
COPY docker/run-dag.sh /usr/local/bin/run-dag
COPY data ./data
COPY dbt ./dbt
COPY dags ./dags
COPY pipeline ./pipeline
COPY site ./site
RUN mkdir -p /app/dist && chown app /app/dist
USER app
CMD ["run-dag"]
