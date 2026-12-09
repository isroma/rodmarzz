"""python -m pipeline [extract|transform|export|render|build|terraform-outputs]"""

import argparse
import logging
from collections.abc import Callable
from typing import Any

from pipeline import export, extract, render, terraform_outputs, transform

STEPS: dict[str, Callable[[], Any]] = {
    "extract": extract.run,
    "transform": transform.run,
    "export": export.run,
    "render": render.run,
}


def main() -> None:
    parser = argparse.ArgumentParser(prog="pipeline", description=__doc__)
    parser.add_argument("step", choices=[*STEPS, "build", "terraform-outputs"])
    step = parser.parse_args().step
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    if step == "terraform-outputs":
        terraform_outputs.run()
    elif step == "build":
        for fn in STEPS.values():
            fn()
    else:
        STEPS[step]()


if __name__ == "__main__":
    main()
