select
    role_id || '_' || _row as achievement_id,
    role_id,
    trim(text) as achievement,
    tags,
    _row as sort_order
from {{ source('raw', 'achievements') }}
