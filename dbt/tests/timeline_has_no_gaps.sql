-- The missing-date test, applied to my own career: warn on gaps longer than max_gap_months.
{{ config(severity = 'warn') }}

select
    role_id,
    gap_months_before
from {{ ref('mart_timeline') }}
where gap_months_before > {{ var('max_gap_months') }}
