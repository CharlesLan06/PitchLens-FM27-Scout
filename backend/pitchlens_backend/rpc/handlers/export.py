"""Player export RPC handlers (CSV / XLSX)."""

from __future__ import annotations

import time
from datetime import datetime, timezone
from pathlib import Path

from ...parser.errors import ImportCancelledError
from ...repositories.errors import ConflictError
from ...schemas.rpc import ExportParams, ExportResult
from ...services.exporters import (
    attach_verification_sources,
    export_columns,
    write_players,
)
from ...services.import_service import CancelCheck, ProgressCallback
from ..context import ApplicationContext
from . import method
from ._common import elapsed_ms, resolve_import_id

_FORMAT_SUFFIX = {"csv": ".csv", "xlsx": ".xlsx"}


def _destination(app: ApplicationContext, params: ExportParams, fmt: str) -> Path:
    suffix = _FORMAT_SUFFIX[fmt]
    if params.destination:
        candidate = Path(params.destination).expanduser()
        if not candidate.is_absolute():
            candidate = Path.cwd() / candidate
        if candidate.suffix.lower() != suffix:
            candidate = candidate.with_suffix(suffix)
    else:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        short = params.import_id[:8] if params.import_id else "latest"
        candidate = app.export_dir / f"pitchlens_players_{short}_{stamp}{suffix}"
    if candidate.exists() and not params.overwrite:
        raise ConflictError(
            f"export file already exists: {candidate} (pass overwrite=true)"
        )
    return candidate


def _export(
    app: ApplicationContext,
    params: ExportParams,
    fmt: str,
    progress: ProgressCallback | None,
    cancel_check: CancelCheck | None,
) -> dict:
    started = time.perf_counter()
    import_id = resolve_import_id(app, params.import_id)
    destination = _destination(app, params, fmt)
    destination.parent.mkdir(parents=True, exist_ok=True)
    total = app.players.count_snapshots(import_id)
    filters = None if params.player_uids is not None else params
    rows = app.players.iter_export(
        import_id, filters, player_uids=params.player_uids
    )
    provenance = app.players.field_provenance(import_id)

    if progress is not None:
        progress("exporting", 0)

    def guarded_rows():
        for index, row in enumerate(rows, start=1):
            if cancel_check is not None and cancel_check():
                raise ImportCancelledError("export cancelled by caller")
            if progress is not None and total and index % 2000 == 0:
                progress("exporting", min(95, int(95 * index / total)))
            yield attach_verification_sources(row, provenance)

    try:
        row_count = write_players(
            destination,
            guarded_rows(),
            format=fmt,
            include_attributes=params.include_attributes,
        )
    except BaseException:
        # Never leave a half-written export behind.
        destination.unlink(missing_ok=True)
        raise
    if progress is not None:
        progress("exporting", 100)
    result = ExportResult(
        path=str(destination),
        file_name=destination.name,
        format=fmt,
        row_count=row_count,
        size_bytes=destination.stat().st_size,
        columns=export_columns(params.include_attributes),
        include_attributes=params.include_attributes,
        elapsed_ms=elapsed_ms(started),
        import_id=import_id,
    )
    return result.model_dump(mode="json")


@method("export.players_csv", ExportParams)
def export_players_csv(
    app: ApplicationContext,
    params: ExportParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    return _export(app, params, "csv", progress, cancel_check)


@method("export.players_xlsx", ExportParams)
def export_players_xlsx(
    app: ApplicationContext,
    params: ExportParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    return _export(app, params, "xlsx", progress, cancel_check)
