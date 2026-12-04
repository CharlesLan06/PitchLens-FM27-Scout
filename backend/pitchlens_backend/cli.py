"""PitchLens backend CLI (Task 2A verification surface).

Examples
--------
    python -m pitchlens_backend init-db --db pitchlens.db
    python -m pitchlens_backend import-save "D:\\saves\\career.fm" --db pitchlens.db
    python -m pitchlens_backend list-imports --db pitchlens.db
    python -m pitchlens_backend show-import --db pitchlens.db --id <uuid>
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any, Sequence

from sqlalchemy import select

from .database.models import SaveImport
from .database.migrate import alembic_config, upgrade_database  # noqa: F401 (re-export)
from .database.session import create_db_engine, create_session_factory, sqlite_url_for_path
from .parser.errors import PitchLensError
from .schemas.imports import SaveImportSchema
from .services.import_service import ImportConfig, ImportService, import_summary_dict
from .services.nation_name_resolver import NationNameResolver

BACKEND_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = Path(os.environ.get("PITCHLENS_DB", "pitchlens.db"))
DEFAULT_ALEMBIC_INI = BACKEND_ROOT / "alembic.ini"
DEFAULT_ALEMBIC_DIR = BACKEND_ROOT / "alembic"


def make_service(
    db_path: str | Path,
    config: ImportConfig,
    *,
    nation_names: NationNameResolver | None = None,
) -> ImportService:
    resolved = upgrade_database(db_path)
    engine = create_db_engine(sqlite_url_for_path(resolved))
    return ImportService(
        create_session_factory(engine), config=config, nation_names=nation_names
    )


def _print_human(summary: SaveImportSchema) -> None:
    tag = " (experimental data)" if summary.is_experimental else ""
    print(f"status: {summary.status.value}{tag}")
    if summary.duplicate:
        print("duplicate: yes - this file hash was already imported")
    print(f"import_id: {summary.id}")
    print(f"file: {summary.file_name}")
    print(f"hash: {summary.file_hash}")
    print(f"game: {summary.game_version} build={summary.build} known_build={summary.known_build}")
    print(f"game_date: {summary.game_date} db_version: {summary.db_version}")
    print(
        "counts: "
        f"players={summary.counts.players} clubs={summary.counts.clubs} "
        f"nations={summary.counts.nations} snapshots={summary.counts.snapshots} "
        f"field_quality={summary.counts.field_quality_rows}"
    )
    print(
        "quality: "
        f"verified={summary.quality.verified} "
        f"unconfirmed={summary.quality.unconfirmed} "
        f"missing={summary.quality.missing} "
        f"not_applicable={summary.quality.not_applicable}"
    )
    print(
        "timings_ms: "
        f"copy={summary.timings.copy_ms} detect={summary.timings.detect_ms} "
        f"nations={summary.timings.nations_ms} clubs={summary.timings.clubs_ms} "
        f"players={summary.timings.players_ms} "
        f"finalize={summary.timings.finalize_ms} total={summary.timings.total_ms}"
    )
    if summary.peak_memory_bytes is not None:
        print(f"peak_traced_mb: {summary.peak_memory_bytes / (1024 * 1024):.2f}")
    if summary.error_message:
        print(f"error: {summary.error_message}")


def _json_dump(payload: Any) -> None:
    print(json.dumps(payload, ensure_ascii=False, indent=2, default=str))


def cmd_init_db(args: argparse.Namespace) -> int:
    path = upgrade_database(args.db)
    print(f"database ready: {path}")
    return 0


def cmd_import_save(args: argparse.Namespace) -> int:
    config = ImportConfig(
        chunk_size=args.chunk_size,
        measure_memory=args.memory,
        keep_temp=args.keep_temp,
        temp_root=Path(args.temp_root) if args.temp_root else None,
    )
    resolver = (
        NationNameResolver.from_csv(args.nation_map) if args.nation_map else None
    )
    service = make_service(args.db, config, nation_names=resolver)
    summary = service.import_save(args.save)
    if args.json:
        _json_dump(import_summary_dict(summary))
    else:
        _print_human(summary)
    return 0


def cmd_rpc_serve(args: argparse.Namespace) -> int:
    from .rpc.server import serve

    db_path = upgrade_database(args.db)
    return serve(
        db_path=db_path,
        export_dir=Path(args.export_dir) if args.export_dir else None,
        max_workers=args.workers,
    )


def cmd_list_imports(args: argparse.Namespace) -> int:
    resolved = upgrade_database(args.db)
    engine = create_db_engine(sqlite_url_for_path(resolved))
    session_factory = create_session_factory(engine)
    with session_factory() as session:
        rows = session.scalars(
            select(SaveImport).order_by(SaveImport.started_at.desc()).limit(args.limit)
        ).all()
        payload = [
            {
                "id": row.id,
                "file_name": row.file_name,
                "status": row.status,
                "game": row.game_version,
                "build": row.build,
                "known_build": row.known_build,
                "experimental": row.is_experimental,
                "started_at": row.started_at,
                "players": (row.counts_json or {}).get("players"),
                "error": row.error_message,
            }
            for row in rows
        ]
    if args.json:
        _json_dump(payload)
        return 0
    if not payload:
        print("no imports")
        return 0
    print(f"{'id':36}  {'status':8}  {'known':5}  {'players':>8}  file")
    for item in payload:
        print(
            f"{item['id']:36}  {item['status']:8}  "
            f"{str(item['known_build']):5}  {item['players']!s:>8}  {item['file_name']}"
        )
    return 0


def cmd_show_import(args: argparse.Namespace) -> int:
    resolved = upgrade_database(args.db)
    engine = create_db_engine(sqlite_url_for_path(resolved))
    service = ImportService(create_session_factory(engine))
    summary = service.get_import(args.id)
    if summary is None:
        print(f"import not found: {args.id}", file=sys.stderr)
        return 1
    _json_dump(import_summary_dict(summary))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="pitchlens", description="PitchLens backend data import CLI"
    )
    parser.add_argument(
        "--db",
        default=str(DEFAULT_DB),
        help="SQLite database path (default: %(default)s)",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    init = sub.add_parser("init-db", help="create/upgrade the database schema")
    init.set_defaults(func=cmd_init_db)

    import_cmd = sub.add_parser(
        "import-save", help="import a .fm save into a new snapshot"
    )
    import_cmd.add_argument("save", help="path to the .fm save file")
    import_cmd.add_argument("--chunk-size", type=int, default=1000)
    import_cmd.add_argument(
        "--memory",
        action="store_true",
        help="measure peak Python allocation and RSS (slower; for benchmarks)",
    )
    import_cmd.add_argument("--keep-temp", action="store_true")
    import_cmd.add_argument("--temp-root", default=None)
    import_cmd.add_argument(
        "--nation-map",
        default=None,
        help="CSV mapping nation_database_id,name for nation.name enrichment",
    )
    import_cmd.add_argument("--json", action="store_true")
    import_cmd.set_defaults(func=cmd_import_save)

    serve = sub.add_parser(
        "rpc-serve", help="run the JSON-RPC NDJSON server on stdio"
    )
    serve.add_argument(
        "--export-dir",
        default=None,
        help="directory for default export paths (default: <db-dir>/exports)",
    )
    serve.add_argument("--workers", type=int, default=4)
    serve.set_defaults(func=cmd_rpc_serve)

    listing = sub.add_parser("list-imports", help="list recent imports")
    listing.add_argument("--limit", type=int, default=20)
    listing.add_argument("--json", action="store_true")
    listing.set_defaults(func=cmd_list_imports)

    show = sub.add_parser("show-import", help="show one import as JSON")
    show.add_argument("--id", required=True)
    show.set_defaults(func=cmd_show_import)
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        return int(args.func(args))
    except PitchLensError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("interrupted", file=sys.stderr)
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
