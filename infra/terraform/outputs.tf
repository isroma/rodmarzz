# Only public-safe fields. Private repos never expose a URL.
output "projects" {
  description = "Side-project repo metadata, ingested by the pipeline as raw.github_repos."
  value = {
    for name, r in data.github_repository.project : name => {
      repo        = name
      description = r.visibility == "public" ? r.description : ""
      html_url    = r.visibility == "public" ? r.html_url : null
      homepage    = r.visibility == "public" && r.homepage_url != "" ? r.homepage_url : null
      visibility  = r.visibility
      topics      = r.visibility == "public" ? sort(r.topics) : []
    }
  }
}

output "say_hi_labels" {
  description = "Issue labels for the Say Hi card."
  value       = { for k, l in github_issue_label.say_hi : k => { color = l.color, description = l.description } }
}

output "issues_url" {
  description = "Where the Say Hi link opens a new issue."
  value       = "${github_repository.site.html_url}/issues/new"
}
