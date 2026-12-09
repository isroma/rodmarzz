-- The Sources card: one row per employer, newest first, with the latest title held there
with stints as (
    select
        company_id,
        company_name,
        short_name,
        client_name,
        min(started_on) as started_on,
        max(coalesce(ended_on, date '9999-12-31')) as ended_on,
        arg_max(title, started_on) as latest_title,
        bool_or(is_current) as is_current
    from {{ ref('mart_timeline') }}
    group by all
)

select
    company_id,
    coalesce(client_name, company_name) as shown_as,
    case when client_name is not null then 'via ' || short_name end as via,
    latest_title,
    year(started_on) as start_year,
    case when is_current then null else year(ended_on) end as end_year,
    is_current,
    row_number() over (order by started_on desc) as sort_order
from stints
