"""comparison_preset.* and role.* persistence and scoring contracts (Task 3B.6)."""

from __future__ import annotations

import pytest

from pitchlens_backend.repositories.errors import RecordNotFoundError
from rpc_support import IMPORT_ID, dispatch


def _save(app, **overrides) -> dict:
    params = {
        "name": "Front three",
        "description": "winger test",
        "player_uids": [1001, 1003],
        "weights": {"finishing": 3.0, "passing": 1.0},
        "role_profile": "winger",
        "save_import_id": IMPORT_ID,
    }
    params.update(overrides)
    return dispatch(app, "comparison_preset.save", params)


def test_save_round_trips_restore_context(rpc_app) -> None:
    saved = _save(rpc_app)
    assert saved["name"] == "Front three"
    assert saved["player_uids"] == [1001, 1003]
    # Presets store the user's raw numbers; normalisation happens at scoring
    # time so the saved values can be shown back in the editor unchanged.
    assert saved["weights"] == {"finishing": 3.0, "passing": 1.0}
    assert saved["role_profile"] == "winger"
    assert saved["save_import_id"] == IMPORT_ID

    listed = dispatch(rpc_app, "comparison_preset.list", {})
    assert listed["count"] == 1
    view = listed["presets"][0]
    assert view["id"] == saved["id"]
    assert view["role_profile"] == "winger"
    assert view["save_import_id"] == IMPORT_ID
    assert view["player_uids"] == [1001, 1003]
    assert view["weights"] == {"finishing": 3.0, "passing": 1.0}


def test_role_profile_is_optional(rpc_app) -> None:
    saved = _save(rpc_app, role_profile=None, save_import_id=None)
    assert saved["role_profile"] is None
    assert saved["save_import_id"] is None

    listed = dispatch(rpc_app, "comparison_preset.list", {})
    assert listed["presets"][0]["role_profile"] is None


def test_update_keeps_identity_and_created_at(rpc_app) -> None:
    saved = _save(rpc_app)
    updated = _save(
        rpc_app,
        preset_id=saved["id"],
        name="Front three v2",
        weights={"passing": 1.0},
        role_profile="playmaker",
    )
    assert updated["id"] == saved["id"]
    assert updated["name"] == "Front three v2"
    assert updated["weights"] == {"passing": 1.0}
    assert updated["created_at"] == saved["created_at"]

    assert dispatch(rpc_app, "comparison_preset.list", {})["count"] == 1


def test_delete_removes_preset(rpc_app) -> None:
    saved = _save(rpc_app)
    deleted = dispatch(
        rpc_app, "comparison_preset.delete", {"preset_id": saved["id"]}
    )
    assert deleted == {"preset_id": saved["id"], "deleted": True}
    assert dispatch(rpc_app, "comparison_preset.list", {})["count"] == 0

    with pytest.raises(RecordNotFoundError):
        dispatch(rpc_app, "comparison_preset.delete", {"preset_id": saved["id"]})


def test_unknown_weights_are_rejected(rpc_app) -> None:
    with pytest.raises(Exception, match="unknown attribute"):
        _save(rpc_app, weights={"nonsense": 1.0})


def test_role_list_exposes_builtin_profiles(rpc_app) -> None:
    data = dispatch(rpc_app, "role.list", {})
    roles = data["profiles"]
    assert len(roles) >= 8
    codes = {role["code"] for role in roles}
    assert {"striker", "winger", "centre_back", "goalkeeper"} <= codes
    for role in roles:
        assert role["builtin"] is True
        assert role["weights"]
        assert sum(role["weights"].values()) == pytest.approx(1.0)


def test_role_score_uses_profile_weights(rpc_app) -> None:
    data = dispatch(
        rpc_app,
        "role.score",
        {"import_id": IMPORT_ID, "player_uids": [1001, 1003], "role_code": "striker"},
    )
    assert data["role"]["code"] == "striker"
    assert len(data["scores"]) == 2
    for score in data["scores"]:
        assert score["role_code"] == "striker"
        assert 0.0 <= score["score_0_100"] <= 100.0
        assert 0.0 <= score["coverage"] <= 1.0
        assert score["missing"] == []


def test_role_score_custom_weights_override(rpc_app) -> None:
    data = dispatch(
        rpc_app,
        "role.score",
        {
            "import_id": IMPORT_ID,
            "player_uids": [1001],
            "role_code": "striker",
            "weights": {"finishing": 1.0},
        },
    )
    contributions = data["scores"][0]["contributions"]
    assert [item["attribute"] for item in contributions] == ["finishing"]
    assert contributions[0]["weight"] == pytest.approx(1.0)


def test_unknown_role_code_is_rejected(rpc_app) -> None:
    with pytest.raises(Exception):
        dispatch(
            rpc_app,
            "role.score",
            {"import_id": IMPORT_ID, "player_uids": [1001], "role_code": "nope"},
        )
