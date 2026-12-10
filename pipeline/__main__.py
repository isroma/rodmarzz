"""python -m pipeline [extract|transform|export|render|build|serve]"""

import argparse
import contextlib
import functools
import logging
from collections.abc import Callable
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from pipeline import config, export, extract, render, transform

STEPS: dict[str, Callable[[], Any]] = {
    "extract": extract.run,
    "transform": transform.run,
    "export": export.run,
    "render": render.run,
}

log = logging.getLogger("pipeline")


def build() -> None:
    for fn in STEPS.values():
        fn()


def serve(port: int = 8000) -> None:
    """Build, then serve dist/ until Ctrl+C."""
    build()
    handler = functools.partial(SimpleHTTPRequestHandler, directory=str(config.DIST))
    with ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        log.info("Serving on http://localhost:%d (Ctrl+C to stop)", port)
        with contextlib.suppress(KeyboardInterrupt):
            server.serve_forever()


def main() -> None:
    parser = argparse.ArgumentParser(prog="pipeline", description=__doc__)
    parser.add_argument("step", choices=[*STEPS, "build", "serve"])
    step = parser.parse_args().step
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    if step == "build":
        build()
    elif step == "serve":
        serve()
    else:
        STEPS[step]()


if __name__ == "__main__":
    main()
