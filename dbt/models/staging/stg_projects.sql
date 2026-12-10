select
    project_id,
    trim(name) as project_name,
    repo,
    status,
    trim(summary) as summary,
    list_transform(stack, t -> lower(trim(t))) as stack,
    sort_order
from {{ source('raw', 'projects') }}
