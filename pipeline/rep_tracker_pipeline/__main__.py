"""Run an importer: python -m rep_tracker_pipeline <name>"""

from __future__ import annotations

import argparse

from .importers import legislators

IMPORTERS = {
    "legislators": legislators.run,
}


def main() -> None:
    parser = argparse.ArgumentParser(prog="rep_tracker_pipeline")
    parser.add_argument("importer", choices=sorted(IMPORTERS))
    args = parser.parse_args()
    IMPORTERS[args.importer]()


if __name__ == "__main__":
    main()
