{# Seeds store months as 'yyyy-mm'. Turn them into the first day of that month. #}
{% macro month_to_date(column) -%}
    cast({{ column }} || '-01' as date)
{%- endmacro %}
