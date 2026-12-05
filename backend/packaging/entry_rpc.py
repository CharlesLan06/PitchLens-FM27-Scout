"""Frozen entry point for the PitchLens RPC sidecar.

This module is packaging-only. It delegates to the same
:func:`pitchlens_backend.rpc.__main__.main` used in development, so the bundled
sidecar keeps the exact stdio protocol. ``--check-bundle`` is a diagnostic mode
used by the release build to prove that PyInstaller resolved the bundled
resources through :data:`sys._MEIPASS`; it writes JSON to stderr (never stdout)
and exits non-zero when a required resource is missing.
"""

from __future__ import annotations

import json
import sys


def _check_bundle() -> int:
    from pitchlens_backend.database.migrate import alembic_root
    from pitchlens_backend.services import nation_name_resolver

    root = alembic_root()
    map_path = nation_name_resolver.default_nation_map_path()
    resolver = nation_name_resolver.load_default_nation_resolver()
    versions = sorted((root / "alembic" / "versions").glob("*.py"))
    report = {
        "frozen": bool(getattr(sys, "frozen", False)),
        "meipass": getattr(sys, "_MEIPASS", None),
        "alembic_root": str(root),
        "alembic_ini": str(root / "alembic.ini"),
        "alembic_ini_exists": (root / "alembic.ini").is_file(),
        "alembic_versions": len(versions),
        "nation_map": str(map_path) if map_path is not None else None,
        "nation_map_exists": bool(map_path is not None and map_path.is_file()),
        "nation_entries": len(resolver),
        "fmsave_version": __import__("fmsave").__version__,
    }
    sys.stderr.write("BUNDLE_CHECK " + json.dumps(report, ensure_ascii=False) + "\n")
    sys.stderr.flush()
    ok = report["alembic_ini_exists"] and report["alembic_versions"] > 0
    ok = ok and report["nation_entries"] > 0
    return 0 if ok else 2


def main() -> int:
    if "--check-bundle" in sys.argv[1:]:
        return _check_bundle()

    from pitchlens_backend.rpc.__main__ import main as rpc_main

    return int(rpc_main() or 0)


if __name__ == "__main__":
    raise SystemExit(main())
