select
    name as extra_name,
    org,
    place,
    {{ month_to_date('started_on') }} as started_on,
    {{ month_to_date('ended_on') }} as ended_on
from {{ source('raw', 'extras') }}
