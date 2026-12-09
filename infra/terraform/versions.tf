terraform {
  required_version = ">= 1.5.7"

  required_providers {
    github = {
      source  = "integrations/github"
      version = "~> 6.6"
    }
  }
}

# Auth comes from GITHUB_TOKEN in the environment (`make tf-apply` passes `gh auth token`).
# State is local and gitignored: this runs from my laptop, never from CI.
provider "github" {
  owner = var.owner
}
