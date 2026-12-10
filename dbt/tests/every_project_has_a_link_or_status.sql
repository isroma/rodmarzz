-- A project needs somewhere to go, or it has to admit it is still in progress.
-- Private repos never get a link, so they must be in progress.
select project_id
from {{ ref('mart_projects') }}
where
    coalesce(homepage_url, repo_url) is null
    and status != 'in progress'
