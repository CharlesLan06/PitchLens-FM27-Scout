"""Comparison preset RPC handlers."""

from __future__ import annotations

from ...schemas.rpc import (
    ComparisonPresetView,
    PresetDeleteParams,
    PresetListParams,
    PresetSaveParams,
)
from ...services.import_service import CancelCheck, ProgressCallback
from ..context import ApplicationContext
from . import method


@method("comparison_preset.save", PresetSaveParams)
def preset_save(
    app: ApplicationContext,
    params: PresetSaveParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    view = app.presets.save(
        name=params.name,
        description=params.description,
        player_uids=params.player_uids,
        weights=params.weights,
        role_profile=params.role_profile,
        save_import_id=params.save_import_id,
        preset_id=params.preset_id,
    )
    return ComparisonPresetView.model_validate(view).model_dump(mode="json")


@method("comparison_preset.list", PresetListParams)
def preset_list(
    app: ApplicationContext,
    params: PresetListParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    views = app.presets.list()
    return {
        "presets": [
            ComparisonPresetView.model_validate(view).model_dump(mode="json")
            for view in views
        ],
        "count": len(views),
    }


@method("comparison_preset.delete", PresetDeleteParams)
def preset_delete(
    app: ApplicationContext,
    params: PresetDeleteParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    return app.presets.delete(params.preset_id)
