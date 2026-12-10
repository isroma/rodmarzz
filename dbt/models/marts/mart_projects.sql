-- The Projects Shipped card: side projects joined to what Terraform reads from their repos
select
    p.project_id,
    p.project_name,
    p.status,
    p.summary,
    p.stack,
    r.visibility,
    r.repo_url,
    case when p.link_homepage then r.homepage_url end as homepage_url,
    p.sort_order
from {{ ref('stg_projects') }} as p
inner join {{ ref('stg_github_repos') }} as r using (repo)
