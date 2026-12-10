select
    project_id,
    trim(name) as project_name,
    repo,
    status,
    trim(summary) as summary,
    list_transform(stack, t -> lower(trim(t))) as stack,
    coalesce(link_homepage, true) as link_homepage,
    sort_order
from {{ source('raw', 'projects') }}
