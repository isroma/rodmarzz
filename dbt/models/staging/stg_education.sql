select
    item,
    institution,
    year,
    kind,
    _row as sort_order
from {{ source('raw', 'education') }}
