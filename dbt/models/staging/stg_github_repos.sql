select
    repo,
    nullif(description, '') as description,
    html_url as repo_url,
    homepage as homepage_url,
    visibility,
    topics
from {{ source('raw', 'github_repos') }}
