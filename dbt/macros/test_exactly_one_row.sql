{# Generic model test: fails unless the model has exactly one row. #}
{% test exactly_one_row(model) %}
select count(*) as n
from {{ model }}
having count(*) != 1
{% endtest %}
