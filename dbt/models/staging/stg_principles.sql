select
    test_name,
    description,
    _row as sort_order
from {{ source('raw', 'principles') }}
