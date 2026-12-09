select distinct
    role_id,
    lower(trim(tech)) as tech
from {{ source('raw', 'role_technologies') }}
