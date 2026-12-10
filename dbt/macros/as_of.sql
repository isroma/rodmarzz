{# The date the build is for. The DAG passes its logical date, so a rerun of a past day gives the same marts. #}
{% macro as_of() -%}
    {%- if var('as_of', none) -%} cast('{{ var("as_of") }}' as date) {%- else -%} current_date {%- endif -%}
{%- endmacro %}
