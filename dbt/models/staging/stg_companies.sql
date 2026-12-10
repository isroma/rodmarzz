select
    company_id,
    trim(name) as company_name,
    coalesce(trim(short_name), trim(name)) as short_name,
    industry,
    city,
    country,
    nullif(trim(client), '') as client_name
from {{ source('raw', 'companies') }}
