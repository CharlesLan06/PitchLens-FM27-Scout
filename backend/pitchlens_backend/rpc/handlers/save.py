"""Save/import RPC handlers."""

from __future__ import annotations

from ...schemas.rpc import (
    SaveDeleteParams,
    SaveImportParams,
    SaveListParams,
    SaveQualityFieldsParams,
    SaveSummaryParams,
)
from ...services.import_service import CancelCheck, ProgressCallback
from ...services.nation_name_resolver import NationNameResolver
from ..context import ApplicationContext
from . import method
from ._common import resolve_import_id


@method("save.import", SaveImportParams)
def save_import(
    app: ApplicationContext,
    params: SaveImportParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    resolver = (
        NationNameResolver.from_csv(params.nation_map)
        if params.nation_map is not None
        else None
    )
    schema = app.saves.import_save(
        params.path,
        progress=progress,
        cancel_check=cancel_check,
        nation_names=resolver,
    )
    return schema.model_dump(mode="json")


@method("save.list", SaveListParams)
def save_list(
    app: ApplicationContext,
    params: SaveListParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    imports = app.saves.list_imports(limit=params.limit)
    return {
        "imports": [item.model_dump(mode="json") for item in imports],
        "count": len(imports),
    }


@method("save.summary", SaveSummaryParams)
def save_summary(
    app: ApplicationContext,
    params: SaveSummaryParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    import_id = resolve_import_id(app, params.import_id)
    return app.saves.dataset_stats(import_id)


@method("save.delete", SaveDeleteParams)
def save_delete(
    app: ApplicationContext,
    params: SaveDeleteParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    """Delete one imported dataset; the original FM save is never touched."""
    return app.saves.delete_import(params.import_id)


@method("save.quality_fields", SaveQualityFieldsParams)
def save_quality_fields(
    app: ApplicationContext,
    params: SaveQualityFieldsParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    return app.saves.quality_fields(
        params.import_id,
        params.status.value,
        limit=params.limit,
        offset=params.offset,
    )
