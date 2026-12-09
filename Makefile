# make build   run the pipeline without Airflow (fast local loop)
# make serve   serve dist/ on http://localhost:8000
# make check   lint + type-check + tests
# make image   build the Docker image; make dag runs the DAG once inside it
# make up      Airflow in Docker Compose on http://localhost:8080
# make tf-plan / tf-apply   Terraform for the repo (local state), then refresh data/terraform/outputs.json

export UV_NO_ENV_FILE := 1
GH_READ_TOKEN ?= $(shell gh auth token 2>/dev/null)
export GH_READ_TOKEN
IMAGE ?= rodmarzz:local
TF := GITHUB_TOKEN=$$(gh auth token) terraform -chdir=infra/terraform

.PHONY: build serve check lint test image dag up tf-plan tf-apply

build:
	uv run python -m pipeline build

serve:
	uv run python -m http.server -d dist 8000

check: lint test

lint:
	uv run ruff check .
	uv run ruff format --check .
	uv run mypy
	uv run sqlfluff lint dbt/models dbt/tests

test:
	uv run pytest

image:
	docker build -f docker/Dockerfile -t $(IMAGE) .

# The DAG logs go to stderr; the built site comes back on stdout as a tar stream (no bind-mount permission issues)
dag: image
	mkdir -p dist
	docker run --rm -e GH_READ_TOKEN $(IMAGE) run-dag --tar | tar -xf - -C dist

up:
	docker compose up --build

tf-plan:
	$(TF) init -input=false && $(TF) plan

tf-apply:
	$(TF) init -input=false && $(TF) apply
	$(TF) apply -refresh-only -auto-approve > /dev/null
	$(TF) output -json | uv run python -m pipeline terraform-outputs
