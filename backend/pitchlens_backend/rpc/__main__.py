"""``python -m pitchlens_backend.rpc`` entry point."""

from __future__ import annotations

import argparse
import os
from pathlib import Path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="pitchlens-rpc",
        description="PitchLens JSON-RPC server over stdio (NDJSON).",
    )
    parser.add_argument(
        "--db",
        default=os.environ.get("PITCHLENS_DB", "pitchlens.db"),
        help="SQLite database path (default: %%PITCHLENS_DB%% or pitchlens.db)",
    )
    parser.add_argument(
        "--export-dir",
        default=None,
        help="directory for exports (default: <db dir>/exports)",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=4,
        help="request worker threads (default: 4)",
    )
    args = parser.parse_args(argv)

    from .server import serve

    export_dir = Path(args.export_dir).expanduser() if args.export_dir else None
    return serve(db_path=args.db, export_dir=export_dir, max_workers=args.workers)


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
