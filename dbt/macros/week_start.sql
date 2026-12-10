{# The Sunday a date's week starts on, as on the GitHub contribution calendar (date_trunc('week') is Monday). #}
{% macro week_start(expr) -%}
    cast(date_trunc('week', {{ expr }} + interval 1 day) - interval 1 day as date)
{%- endmacro %}
