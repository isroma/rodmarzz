-- One row: who, what, and where the current role is
with timeline as (
    select * from {{ ref('mart_timeline') }}
),

role_now as (
    select * from timeline
    where is_current
),

career as (
    select min(started_on) as career_started_on from timeline
)

select
    p.full_name,
    p.headline,
    p.based_in,
    p.github_login,
    p.linkedin_url,
    p.github_url,
    p.email_url,
    cur.title as current_title,
    cur.company_name as current_company,
    cur.summary as now_summary,
    cur.team_size_led,
    career.career_started_on
from {{ ref('stg_profile') }} as p
cross join role_now as cur
cross join career
