-- The Projects Shipped card: side projects joined to what Terraform reads from their repos
with stack as (
    -- The stack as the page writes it (dbt, DuckDB, OpenTofu), in the order it was typed
    select
        s.project_id,
        list(t.label order by s.pos) as stack_labels
    from (
        select
            project_id,
            unnest(stack) as tech,
            generate_subscripts(stack, 1) as pos
        from {{ ref('stg_projects') }}
    ) as s
    inner join {{ ref('stg_technologies') }} as t using (tech)
    group by s.project_id
)

select
    p.project_id,
    p.project_name,
    p.status,
    p.summary,
    p.stack,
    coalesce(st.stack_labels, []) as stack_labels,
    r.visibility,
    r.repo_url,
    case when p.link_homepage then r.homepage_url end as homepage_url,
    p.sort_order
from {{ ref('stg_projects') }} as p
inner join {{ ref('stg_github_repos') }} as r using (repo)
left join stack as st using (project_id)
