select
    lower(trim(tech)) as tech,
    category
from {{ source('raw', 'technologies') }}
