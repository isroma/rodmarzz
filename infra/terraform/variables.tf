variable "owner" {
  description = "GitHub account that owns the repos."
  type        = string
  default     = "isroma"
}

variable "projects" {
  description = "Side-project repos shown on the Projects Shipped card. Read only: Terraform never changes them."
  type        = set(string)
  default     = ["sol-y-cerveza", "badajoz-surfers", "rodmarzz"]
}

variable "say_hi_labels" {
  description = "Issue labels behind the Say Hi card. Visitors pick one when they open an issue."
  type = map(object({
    color       = string
    description = string
  }))
  default = {
    "hire-me"             = { color = "bf4520", description = "You have a role in mind" }
    "beer-recommendation" = { color = "e0a526", description = "A terrace Sol y Cerveza is missing" }
    "bug-in-my-career"    = { color = "4f5d75", description = "Something on the page is wrong" }
    "just-saying-hi"      = { color = "8a94a6", description = "No agenda, just hello" }
  }
}

variable "read_token" {
  description = "Read-only token for the side-project repos (TF_VAR_read_token). CI secret GH_READ_TOKEN."
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.read_token) > 0
    error_message = "Set TF_VAR_read_token, or the read provider would fall back to the write token."
  }
}

variable "state_passphrase" {
  description = "Encrypts the state and plans (TF_VAR_state_passphrase). CI secret TF_STATE_PASSPHRASE; macOS Keychain locally."
  type        = string
  sensitive   = true
}
