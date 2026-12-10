terraform {
  required_version = ">= 1.10"

  required_providers {
    github = {
      source  = "integrations/github"
      version = "~> 6.6"
    }
  }

  # State lives in this repo, on the `tfstate` branch, encrypted (OpenTofu state encryption).
  # The workflow checks it out next to the code before every plan/apply and commits it back after.
  encryption {
    key_provider "pbkdf2" "passphrase" {
      passphrase = var.state_passphrase
    }
    method "aes_gcm" "state" {
      keys = key_provider.pbkdf2.passphrase
    }
    state {
      method   = method.aes_gcm.state
      enforced = true
    }
    plan {
      method   = method.aes_gcm.state
      enforced = true
    }
  }
}

# Two tokens, least privilege:
#   default   writes this repo only. GITHUB_TOKEN env: the GH_TF_TOKEN secret in CI, `gh auth token` locally
#   read      reads the side-project repos, no write access anywhere (GH_READ_TOKEN secret)
provider "github" {
  owner = var.owner
}

provider "github" {
  alias = "read"
  owner = var.owner
  token = var.read_token
}
