"""`terraform output -json` (stdin) -> data/terraform/outputs.json, keeping only the values."""

import json
import sys

from pipeline import config


def run() -> None:
    outputs = json.load(sys.stdin)
    values = {name: o["value"] for name, o in outputs.items()}
    path = config.DATA / "terraform" / "outputs.json"
    path.write_text(json.dumps(values, indent=2, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")
    print(f"wrote {path.relative_to(config.ROOT)}")
