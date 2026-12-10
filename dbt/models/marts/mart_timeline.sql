-- One row per role, in order, with tenure and the gap since the previous role
with roles as (
    select
        r.*,
        c.company_name,
        c.short_name,
        c.client_name,
        coalesce(r.ended_on, date_trunc('month', {{ as_of() }})) as effective_end
    from {{ ref('stg_roles') }} as r
    inner join {{ ref('stg_companies') }} as c using (company_id)
)

select
    role_id,
    company_id,
    company_name,
    short_name,
    client_name,
    title,
    location,
    started_on,
    ended_on,
    is_current,
    team_size_led,
    summary,
    datediff('month', started_on, effective_end) as tenure_months,
    datediff('month', lag(effective_end) over (order by started_on), started_on) as gap_months_before,
    row_number() over (order by started_on) as sort_order
from roles
