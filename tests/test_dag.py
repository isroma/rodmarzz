"""DAG integrity. Skipped when Airflow isn't installed (it lives in the `airflow` dependency group)."""

from itertools import pairwise

import pytest

from tests.conftest import ROOT

pytest.importorskip("airflow")


def test_build_site_dag_loads_in_order() -> None:
    from airflow.models import DagBag

    bag = DagBag(dag_folder=str(ROOT / "dags"), include_examples=False)
    assert bag.import_errors == {}
    dag = bag.dags["build_site"]  # get_dag() would need the metadata DB
    order = ["extract", "dbt_build", "export", "render"]
    for upstream, downstream in pairwise(order):
        assert downstream in dag.get_task(upstream).downstream_task_ids
