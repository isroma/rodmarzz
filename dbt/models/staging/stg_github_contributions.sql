select
    cast(contribution_date as date) as contribution_date,
    contribution_count
from {{ source('raw', 'github_contributions') }}
