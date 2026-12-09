# Side projects are read, not managed: their repos stay exactly as they are.
# The outputs below are a pipeline source; the Projects Shipped card is rendered from them.
data "github_repository" "project" {
  for_each  = var.projects
  full_name = "${var.owner}/${each.key}"
}
