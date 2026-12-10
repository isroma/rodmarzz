#!/bin/sh
# Run the build_site DAG once, the same way CI and the nightly deploy do.
# With --tar, logs go to stderr and the built site is written to stdout as a tar stream.
set -eu
if [ "${1:-}" = "--tar" ]; then
  airflow db migrate > /dev/null 2>&1
  airflow dags test build_site >&2
  tar -C /app/dist -cf - .
else
  airflow db migrate > /dev/null
  exec airflow dags test build_site
fi
