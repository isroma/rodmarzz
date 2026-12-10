-- Contribution calendar by week, bucketed 0-4 for the heatmap on the factory floor.
-- Buckets are quartiles of the non-zero weeks, so the shape shows and the totals don't.
with weeks as (
    select
        date_trunc('week', contribution_date) as week_start,
        sum(contribution_count) as contributions
    from {{ ref('stg_github_contributions') }}
    group by all
),

ranked as (
    select
        *,
        case when contributions > 0 then ntile(4) over (partition by contributions > 0 order by contributions) end
            as quartile
    from weeks
)

select
    week_start,
    contributions,
    coalesce(quartile, 0) as intensity,
    row_number() over (order by week_start) as sort_order
from ranked
