-- Every technology listed on a project exists in the technologies table.
with project_stack as (
    select
        project_id,
        unnest(stack) as tech
    from {{ ref('stg_projects') }}
)

select
    project_stack.project_id,
    project_stack.tech
from project_stack
left join {{ ref('stg_technologies') }} as t on project_stack.tech = t.tech
where t.tech is null
