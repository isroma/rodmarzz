select
    name as full_name,
    headline,
    based_in,
    github_login,
    linkedin_url,
    github_url,
    email_url
from {{ source('raw', 'profile') }}
