select
    lower(trim(tech)) as tech,
    coalesce(trim(label), lower(trim(tech))) as label,
    category,
    featured
from {{ source('raw', 'technologies') }}
