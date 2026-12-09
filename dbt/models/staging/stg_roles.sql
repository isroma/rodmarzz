select
    role_id,
    company_id,
    trim(title) as title,
    {{ month_to_date('started_on') }} as started_on,
    {{ month_to_date('ended_on') }} as ended_on,
    ended_on is null as is_current,
    location,
    team_size_led,
    trim(summary) as summary
from {{ source('raw', 'roles') }}
