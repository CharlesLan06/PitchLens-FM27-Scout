"""Role profile listing and role scoring RPC handlers."""

from __future__ import annotations

import time

from ...engines.role_scoring import (
    BUILTIN_ROLE_PROFILES,
    ROLE_PROFILE_BY_CODE,
    normalise_weights,
    score_attributes,
)
from ...repositories.errors import RecordNotFoundError
from ...schemas.player import flatten_attribute_mapping
from ...schemas.rpc import (
    PlayerRoleScore,
    RoleListParams,
    RoleProfileView,
    RoleScoreParams,
    RoleScoreResult,
)
from ...services.import_service import CancelCheck, ProgressCallback
from ..context import ApplicationContext
from . import method
from ._common import elapsed_ms, resolve_import_id


def _profile_view(profile) -> RoleProfileView:
    return RoleProfileView(
        code=profile.code,
        name=profile.name,
        description=profile.description,
        weights=dict(profile.weights),
        source=profile.source,
        license=profile.license,
        builtin=True,
    )


@method("role.list", RoleListParams)
def role_list(
    app: ApplicationContext,
    params: RoleListParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    return {
        "profiles": [
            _profile_view(profile).model_dump(mode="json")
            for profile in BUILTIN_ROLE_PROFILES
        ]
    }


@method("role.score", RoleScoreParams)
def role_score(
    app: ApplicationContext,
    params: RoleScoreParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    started = time.perf_counter()
    profile = ROLE_PROFILE_BY_CODE.get(params.role_code)
    if profile is None:
        raise ValueError(f"unknown role profile: {params.role_code!r}")
    weights = (
        normalise_weights(params.weights)
        if params.weights is not None
        else dict(profile.weights)
    )
    import_id = resolve_import_id(app, params.import_id)
    snapshots = app.players.snapshots(import_id, params.player_uids)
    missing = [uid for uid in params.player_uids if uid not in snapshots]
    if missing:
        raise RecordNotFoundError(
            f"player(s) not found in import {import_id}: {sorted(missing)}",
            resource="player",
        )

    scores: list[dict] = []
    for uid in params.player_uids:
        snapshot = snapshots[uid]
        result = score_attributes(
            flatten_attribute_mapping(snapshot.get("attributes_json")), weights
        )
        scores.append(
            PlayerRoleScore(
                player_uid=uid,
                name=snapshot.get("name"),
                role_code=profile.code,
                **result.as_dict(),
            ).model_dump(mode="json")
        )
    return RoleScoreResult(
        role=_profile_view(profile),
        scores=scores,
        elapsed_ms=elapsed_ms(started),
    ).model_dump(mode="json")
