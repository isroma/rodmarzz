# tfstate

OpenTofu state for this repo, encrypted with OpenTofu state encryption (AES-GCM, PBKDF2 passphrase in an Actions secret).
Written by the `infra` workflow, one commit per apply. `outputs.json` holds the public-safe outputs the pipeline reads.
