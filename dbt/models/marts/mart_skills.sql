-- Years with each technology, derived from role dates x role technologies.
-- Roles never overlap (tested), so summing months per tech does not double count.
with per_tech as (
    select
        t.tech,
        t.label,
        t.category,
        t.featured,
        sum(tl.tenure_months) as months_used,
        min(tl.started_on) as first_used_on,
        bool_or(tl.is_current) as is_current,
        count(*) as roles_used_in
    from {{ ref('stg_role_technologies') }}
    inner join {{ ref('stg_technologies') }} as t using (tech)
    inner join {{ ref('mart_timeline') }} as tl using (role_id)
    group by all
)

select
    tech,
    label,
    category,
    featured,
    round(months_used / 12.0, 1) as years_used,
    first_used_on,
    is_current,
    roles_used_in,
    row_number() over (order by is_current desc, months_used desc, tech asc) as sort_order
from per_tech
