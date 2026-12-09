-- Two roles at different companies cannot overlap. Months are inclusive at the edges:
-- ending in July and starting the next role in July is a handover, not an overlap.
select
    a.role_id,
    b.role_id as overlaps_with
from {{ ref('mart_timeline') }} as a
inner join {{ ref('mart_timeline') }} as b
    on
        a.company_id != b.company_id
        and a.started_on < b.started_on
        and b.started_on < coalesce(a.ended_on, date '9999-12-31')
