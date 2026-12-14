select
    trim(item) as item,
    link,
    _row as sort_order
from {{ source('raw', 'after_hours') }}
