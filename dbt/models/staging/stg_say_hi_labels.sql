select
    label,
    '#' || color as color,
    description,
    issues_url || '?labels=' || label as new_issue_url
from {{ source('raw', 'say_hi_labels') }}
