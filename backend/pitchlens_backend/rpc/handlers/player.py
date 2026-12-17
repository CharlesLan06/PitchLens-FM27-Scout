"""Player search / detail / comparison RPC handlers."""

from __future__ import annotations

import time

from ...engines.comparison import PlayerComparisonInput, compare
from ...repositories.errors import RecordNotFoundError
from ...schemas.player import ATTRIBUTE_NAMES, flatten_attribute_mapping
from ...schemas.rpc import (
    ComparisonResult,
    PlayerCompareParams,
    PlayerDetail,
    PlayerGetParams,
    PlayerSearchParams,
    PlayerSearchResult,
)
from ...services.import_service import CancelCheck, ProgressCallback
from ...services.player_view import (
    attribute_quality,
    build_detail,
    list_item,
    nation_view,
    quality_nation,
)
from ..context import ApplicationContext
from . import method
from ._common import elapsed_ms, resolve_import_id

MISSING = "missing"


@method("player.search", PlayerSearchParams)
def player_search(
    app: ApplicationContext,
    params: PlayerSearchParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    started = time.perf_counter()
    import_id = resolve_import_id(app, params.import_id)
    rows, total = app.players.search(import_id, params)
    nation_quality = app.players.nation_name_quality(import_id)
    ability_quality = app.players.aggregate_player_quality(import_id)
    items = [list_item(row, nation_quality, ability_quality) for row in rows]
    warnings: list[str] = []
    named = sum(
        1
        for key, (status, _note) in nation_quality.items()
        if key != "*" and status == "verified"
    )
    if named == 0:
        warnings.append(
            "nation names are unavailable in this import (fmsave cannot decode "
            "nation.name); labels fall back to '#<nation_id>'"
        )
    page_count = (total + params.page_size - 1) // params.page_size if total else 0
    result = PlayerSearchResult(
        import_id=import_id,
        total=total,
        page=params.page,
        page_size=params.page_size,
        page_count=page_count,
        items=items,
        elapsed_ms=elapsed_ms(started),
        warnings=warnings,
    )
    return result.model_dump(mode="json")


@method("player.get", PlayerGetParams)
def player_get(
    app: ApplicationContext,
    params: PlayerGetParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    import_id = resolve_import_id(app, params.import_id)
    snapshot = app.players.require_snapshot(import_id, params.player_uid)
    detail = build_detail(
        snapshot,
        import_id=import_id,
        aggregate_quality=app.players.aggregate_player_quality(import_id),
        player_quality=app.players.player_field_quality(import_id, params.player_uid),
        nation_quality=app.players.nation_name_quality(import_id),
        provenance=app.players.field_provenance(import_id),
    )
    if detail["data_quality"]["nation_name_status"] == MISSING:
        detail["warnings"] = [
            "nation.name is missing for this player; the label falls back to "
            f"'{detail['nation']['label']}'"
        ]
    return PlayerDetail.model_validate(detail).model_dump(mode="json")


@method("player.compare", PlayerCompareParams)
def player_compare(
    app: ApplicationContext,
    params: PlayerCompareParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    started = time.perf_counter()
    import_id = resolve_import_id(app, params.import_id)
    snapshots = app.players.snapshots(import_id, params.player_uids)
    missing = [uid for uid in params.player_uids if uid not in snapshots]
    if missing:
        raise RecordNotFoundError(
            f"player(s) not found in import {import_id}: {sorted(missing)}",
            resource="player",
        )
    nation_quality = app.players.nation_name_quality(import_id)
    aggregate_quality = app.players.aggregate_player_quality(import_id)
    ca_status = aggregate_quality.get("ability.current", ("unconfirmed", None))[0]
    pa_status = aggregate_quality.get("ability.potential", ("unconfirmed", None))[0]

    inputs: list[PlayerComparisonInput] = []
    for uid in params.player_uids:
        snapshot = snapshots[uid]
        quality = app.players.player_field_quality(import_id, uid)
        values, statuses = attribute_quality(
            flatten_attribute_mapping(snapshot.get("attributes_json")), quality
        )
        nation_status, nation_note = quality_nation(
            snapshot.get("nation_name"), nation_quality, snapshot.get("nation_id")
        )
        label = nation_view(
            snapshot.get("nation_id"),
            snapshot.get("nation_name"),
            nation_status,
            nation_note,
        )["label"]
        inputs.append(
            PlayerComparisonInput(
                player_uid=uid,
                name=snapshot.get("name"),
                age=snapshot.get("age"),
                nation_label=label,
                club_name=snapshot.get("club_name"),
                primary_position=snapshot.get("primary_position"),
                attributes={name: values[name] for name in ATTRIBUTE_NAMES},
                attribute_status=statuses,
                ca=snapshot.get("ca"),
                pa=snapshot.get("pa"),
                ca_status=ca_status,
                pa_status=pa_status,
                snapshot_quality=snapshot.get("quality_status") or "unconfirmed",
            )
        )

    result = compare(
        inputs,
        weights=params.weights,
        role_profile=params.role_profile,
        include_ability=params.include_ability,
    )
    result["elapsed_ms"] = elapsed_ms(started)
    return ComparisonResult.model_validate(result).model_dump(mode="json")
