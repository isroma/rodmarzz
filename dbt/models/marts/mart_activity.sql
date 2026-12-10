-- Contributions per month since my first role, every month present (zero when GitHub has nothing),
-- bucketed 0-4 for the heatmap on the factory floor. Buckets are quartiles of the non-zero months,
-- so the shape shows and the totals don't.
with days as (
    select * from {{ ref('stg_github_contributions') }}
),

months as (
    select cast(unnest(generate_series(
        (select date_trunc('month', min(started_on)) from {{ ref('mart_timeline') }}),
        date_trunc('month', current_date),
        interval 1 month
    )) as date) as month_start
),

per_month as (
    select
        months.month_start,
        coalesce(sum(days.contribution_count), 0) as contributions
    from months
    left join days on date_trunc('month', days.contribution_date) = months.month_start
    group by months.month_start
),

ranked as (
    select
        *,
        case
            when contributions > 0
                then ntile(4) over (partition by contributions > 0 order by contributions)
        end as quartile
    from per_month
)

select
    month_start,
    contributions,
    coalesce(quartile, 0) as intensity,
    row_number() over (order by month_start) as sort_order
from ranked
where (select count(*) from days) > 0
