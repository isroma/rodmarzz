# Side projects are read, not managed: their repos stay exactly as they are.
# The outputs are a pipeline source: CI commits them to the tfstate branch and the Projects card is rendered from them.
data "github_repository" "project" {
  provider  = github.read
  for_each  = var.projects
  full_name = "${var.owner}/${each.key}"
}
