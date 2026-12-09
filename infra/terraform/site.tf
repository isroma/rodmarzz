# This repo is the one thing Terraform owns.
import {
  to = github_repository.site
  id = "rodmarzz"
}

resource "github_repository" "site" {
  name         = "rodmarzz"
  description  = "The pipeline that builds my landing page: Airflow, dbt, DuckDB, Terraform, Docker"
  homepage_url = "https://${var.owner}.github.io/rodmarzz/"
  visibility   = "public"
  topics       = ["airflow", "dbt", "duckdb", "terraform", "docker", "github-actions", "data-engineering", "portfolio"]

  has_issues             = true
  has_wiki               = false
  has_projects           = false
  has_discussions        = false
  allow_merge_commit     = false
  allow_rebase_merge     = false
  allow_squash_merge     = true
  delete_branch_on_merge = true

  lifecycle {
    prevent_destroy = true
  }
}

# Pages is published by the deploy workflow (actions/deploy-pages), not from a branch.
resource "github_repository_pages" "site" {
  repository = github_repository.site.name
  build_type = "workflow"
}

# Changes reach main through a PR with green checks. No approval count: I review and merge my own PRs.
resource "github_branch_protection" "main" {
  repository_id  = github_repository.site.node_id
  pattern        = "main"
  enforce_admins = false

  required_pull_request_reviews {
    required_approving_review_count = 0
  }

  required_status_checks {
    strict   = false
    contexts = ["checks", "image"]
  }
}

resource "github_issue_label" "say_hi" {
  for_each    = var.say_hi_labels
  repository  = github_repository.site.name
  name        = each.key
  color       = each.value.color
  description = each.value.description
}
