{# Generic test: no value in the column is longer than `length` characters. #}
{% test max_length(model, column_name, length) %}
select {{ column_name }}
from {{ model }}
where length({{ column_name }}) > {{ length }}
{% endtest %}
