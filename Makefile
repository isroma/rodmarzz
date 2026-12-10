# make build   run the pipeline without Airflow (fast local loop)
# make serve   serve dist/ on http://localhost:8000
# make check   lint + type-check + tests
# make image   build the Docker image; make dag runs the DAG once inside it
# make up      Airflow in Docker Compose on http://localhost:8080
# make tf-plan see what CI would apply. Applies only happen in CI, on merge to main

export UV_NO_ENV_FILE := 1
GH_READ_TOKEN ?= $(shell gh auth token 2>/dev/null)
export GH_READ_TOKEN
IMAGE ?= rodmarzz:local
TOFU := GITHUB_TOKEN=$$(gh auth token) TF_VAR_read_token=$$(gh auth token) \
	TF_VAR_state_passphrase=$$(security find-generic-password -a rodmarzz -s rodmarzz-tf-state-passphrase -w) \
	tofu -chdir=infra/terraform

.PHONY: build serve check lint test image dag up tf-outputs tf-pull tf-plan

build: tf-outputs
	uv run python -m pipeline build

serve:
	uv run python -m http.server -d dist 8000

check: lint test

lint:
	uv run ruff check .
	uv run ruff format --check .
	uv run mypy
	uv run sqlfluff lint dbt/models dbt/tests

test: tf-outputs
	uv run pytest

image: tf-outputs
	docker build -f docker/Dockerfile -t $(IMAGE) .

# The DAG logs go to stderr; the built site comes back on stdout as a tar stream (no bind-mount permission issues)
dag: image
	mkdir -p dist
	docker run --rm -e GH_READ_TOKEN $(IMAGE) run-dag --tar | tar -xf - -C dist

up: tf-outputs
	docker compose up --build

# OpenTofu outputs (public-safe repo metadata) from the last apply, kept next to the encrypted state
tf-outputs:
	mkdir -p data/terraform
	git fetch -q origin tfstate
	git show FETCH_HEAD:outputs.json > data/terraform/outputs.json

tf-pull:
	git fetch -q origin tfstate
	git show FETCH_HEAD:terraform.tfstate > infra/terraform/terraform.tfstate

tf-plan: tf-pull
	$(TOFU) init -input=false && $(TOFU) plan
