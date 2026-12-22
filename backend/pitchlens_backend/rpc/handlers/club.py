"""My Club RPC handlers: club search, squad payload and the tactics catalogue."""

from __future__ import annotations

from typing import Any

from ...engines.tactics_catalog import role_catalog_payload
from ...engines.tactics_scoring import (
    POSITION_FIT_SOURCE_SAVE,
    build_position_fit,
    score_all_roles,
)
from ...repositories.errors import RecordNotFoundError
from ...schemas.player import flatten_attribute_mapping
from ...schemas.rpc import (
    ClubSearchParams,
    ClubSquadParams,
    TacticsCatalogParams,
)
from ...services.import_service import CancelCheck, ProgressCallback
from ...services.player_view import (
    QualityMap,
    attribute_quality,
    combined_ability_status,
    nation_view,
)
from ..context import ApplicationContext
from . import method
from ._common import resolve_import_id


@method("tactics.catalog", TacticsCatalogParams)
def tactics_catalog(
    app: ApplicationContext,
    params: TacticsCatalogParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    return role_catalog_payload()


@method("club.search", ClubSearchParams)
def club_search(
    app: ApplicationContext,
    params: ClubSearchParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    import_id = resolve_import_id(app, params.import_id)
    query = (params.query or "").strip()
    matches = app.clubs.search_clubs(import_id, query, params.limit)
    return {
        "import_id": import_id,
        "query": query,
        "count": len(matches),
        "matches": matches,
    }


def _position_lists(raw_positions: object) -> tuple[list[str], list[str]]:
    if not isinstance(raw_positions, dict):
        return [], []
    natural = raw_positions.get("natural")
    accomplished = raw_positions.get("accomplished")
    return (
        [str(item).upper() for item in natural] if isinstance(natural, list) else [],
        [str(item).upper() for item in accomplished] if isinstance(accomplished, list) else [],
    )


def _squad_player(
    row: dict[str, Any],
    *,
    aggregate_quality: QualityMap,
    nation_quality: QualityMap,
    ability_quality: QualityMap,
) -> dict[str, Any]:
    raw_attributes = flatten_attribute_mapping(row.get("attributes_json"))
    values, statuses = attribute_quality(raw_attributes, aggregate_quality)
    position_fit = build_position_fit(row.get("positions_json"), values, statuses)
    role_fit = score_all_roles(values, statuses)
    natural, accomplished = _position_lists(row.get("positions_json"))
    nation_id = row.get("nation_id")
    nation_status, nation_note = nation_quality.get(
        str(nation_id), nation_quality.get("*", ("missing", None))
    )
    nation = nation_view(nation_id, row.get("nation_name"), nation_status, nation_note)
    ca = row.get("ca")
    pa = row.get("pa")
    contract_end = row.get("contract_end_date")
    return {
        "player_uid": int(row["player_uid"]),
        "name": row.get("name"),
        "age": row.get("age"),
        "nation_id": nation_id,
        "nation_label": nation["label"],
        "nation_status": nation["status"],
        "primary_position": row.get("primary_position"),
        "position_group": row.get("position_group"),
        "natural_positions": natural,
        "accomplished_positions": accomplished,
        "ca": ca,
        "pa": pa,
        "ability_status": combined_ability_status(ca, pa, ability_quality),
        "quality_status": row.get("quality_status") or "unconfirmed",
        "contract_end_date": contract_end.isoformat() if hasattr(contract_end, "isoformat") else contract_end,
        "position_fit": position_fit,
        "role_fit": role_fit,
        "attributes_missing_count": sum(
            1 for status in statuses.values() if status == "missing"
        ),
    }


@method("club.squad", ClubSquadParams)
def club_squad(
    app: ApplicationContext,
    params: ClubSquadParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    import_id = resolve_import_id(app, params.import_id)
    club_name = (params.club_name or "").strip() or None
    found = app.clubs.squad(
        import_id, club_uid=params.club_uid, club_name=club_name
    )
    if found is None:
        raise RecordNotFoundError(
            f"club not found in import {import_id}", resource="club"
        )

    nation_quality = app.players.nation_name_quality(import_id)
    aggregate_quality = app.players.aggregate_player_quality(import_id)
    ability_quality = aggregate_quality
    players = [
        _squad_player(
            row,
            aggregate_quality=aggregate_quality,
            nation_quality=nation_quality,
            ability_quality=ability_quality,
        )
        for row in found["rows"]
    ]
    warnings: list[str] = []
    if players and not any(
        entry["source"] == POSITION_FIT_SOURCE_SAVE
        for player in players
        for entry in player["position_fit"].values()
    ):
        warnings.append(
            "当前导入未提供存档位置熟练度，位置契合已退回 PitchLens 编辑位置评分。"
        )
    return {
        "import_id": import_id,
        "club": found["club"],
        "players": players,
        "warnings": warnings,
    }
