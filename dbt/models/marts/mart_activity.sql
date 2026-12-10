-- Contributions per week (Sunday to Saturday, as on GitHub) for the last year,
-- every week present (zero when GitHub has nothing),
-- bucketed 0-4 for the heatmap on the factory floor. Buckets are quartiles of the non-zero weeks,
-- so the shape shows and the totals don't.
with days as (
    select * from {{ ref('stg_github_contributions') }}
),

weeks as (
    select cast(unnest(generate_series(
        {{ week_start(as_of() ~ ' - interval 51 week') }},
        {{ week_start(as_of()) }},
        interval 1 week
    )) as date) as week_start
),

per_week as (
    select
        weeks.week_start,
        coalesce(sum(days.contribution_count), 0) as contributions
    from weeks
    left join days on {{ week_start('days.contribution_date') }} = weeks.week_start
    group by weeks.week_start
),

ranked as (
    select
        *,
        case
            when contributions > 0
                then ntile(4) over (partition by contributions > 0 order by contributions)
        end as quartile
    from per_week
)

select
    week_start,
    contributions,
    coalesce(quartile, 0) as intensity,
    row_number() over (order by week_start) as sort_order
from ranked
where (select count(*) from days) > 0
