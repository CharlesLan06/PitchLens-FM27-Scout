"""Deleting imported datasets without touching the original FM save."""

from __future__ import annotations

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from pitchlens_backend.database.models import (
    Club,
    FieldQuality,
    Nation,
    Player,
    SaveImport,
    SavePlayerSnapshot,
)
from pitchlens_backend.repositories.errors import ConflictError, RecordNotFoundError
from rpc_support import IMPORT_ID, NOW, PLAYERS, dispatch

SECOND_ID = "imp-second-0002"


def _add_second_import(app, *, status: str = "ready") -> dict[str, int]:
    """Add import B sharing one player, club and nation with the seed import."""
    with app.session_factory() as session, session.begin():
        session.add(
            SaveImport(
                id=SECOND_ID,
                file_hash="1" * 64,
                file_name="second.fm",
                file_size_bytes=2048,
                game_version="FM26",
                build="27.1.1+2511875",
                build_number=2511875,
                known_build=False,
                is_experimental=True,
                status=status,
                started_at=NOW,
                completed_at=NOW if status == "ready" else None,
                fmsave_version="0.17.0",
                adapter_version="2a.1",
                counts_json={"players": 3, "clubs": 2, "nations": 2},
                quality_json={
                    "verified": 1,
                    "unconfirmed": 1,
                    "missing": 0,
                    "not_applicable": 0,
                },
                timings_json={"total_ms": 5},
                warnings_json=[],
            )
        )
        session.flush()
        # Shared identities 10 / 9001 / player 1001; new identities 12 / 9101 / 2001-2002.
        session.add_all(
            [
                Nation(
                    nation_id=12,
                    database_id=500003,
                    name=None,
                    last_seen_import_id=SECOND_ID,
                    updated_at=NOW,
                ),
                Club(
                    club_uid=9101,
                    unique_id=9201,
                    name="Delta Athletic",
                    short_name="Delta",
                    nation_id=12,
                    last_seen_import_id=SECOND_ID,
                    updated_at=NOW,
                ),
                Player(
                    player_uid=2001,
                    unique_id=7001,
                    name="Second Only One",
                    first_seen_import_id=SECOND_ID,
                    last_seen_import_id=SECOND_ID,
                    created_at=NOW,
                    updated_at=NOW,
                ),
                Player(
                    player_uid=2002,
                    unique_id=7002,
                    name="Second Only Two",
                    first_seen_import_id=SECOND_ID,
                    last_seen_import_id=SECOND_ID,
                    created_at=NOW,
                    updated_at=NOW,
                ),
            ]
        )
        session.flush()
        for uid, name, nation_id, club_uid in (
            (1001, "Aaron Anchor", 10, 9001),
            (2001, "Second Only One", 12, 9101),
            (2002, "Second Only Two", 12, 9101),
        ):
            session.add(
                SavePlayerSnapshot(
                    save_import_id=SECOND_ID,
                    player_uid=uid,
                    name=name,
                    age=20,
                    nation_id=nation_id,
                    club_uid=club_uid,
                    positions_json={},
                    attributes_json={},
                    quality_status="unconfirmed",
                    created_at=NOW,
                )
            )
        session.add_all(
            [
                FieldQuality(
                    save_import_id=SECOND_ID,
                    entity_type="player",
                    entity_uid="*",
                    field_name="attributes.pace",
                    status="verified",
                    note="fixture evidence",
                ),
                FieldQuality(
                    save_import_id=SECOND_ID,
                    entity_type="player",
                    entity_uid="*",
                    field_name="ability.current",
                    status="unconfirmed",
                    note="fixture evidence",
                ),
            ]
        )
    return {"players": 2, "clubs": 1, "nations": 1, "snapshots": 3, "field_quality_rows": 2}


def _count(app, model, *conditions) -> int:
    with app.session_factory() as session:
        query = select(func.count()).select_from(model)
        if conditions:
            query = query.where(*conditions)
        return int(session.scalar(query) or 0)


def _add_user_data(app) -> None:
    shortlist = dispatch(app, "shortlist.create", {"name": "Keep me", "description": None})
    dispatch(
        app,
        "shortlist.add_member",
        {"shortlist_id": shortlist["id"], "player_uid": 2001, "note": "user note"},
    )
    dispatch(
        app,
        "comparison_preset.save",
        {
            "name": "Second import comparison",
            "description": None,
            "player_uids": [2001, 2002],
            "weights": {"pace": 1.0},
            "role_profile": None,
            "save_import_id": SECOND_ID,
        },
    )


def test_delete_import_removes_only_its_dataset_and_preserves_user_data(rpc_app) -> None:
    _add_second_import(rpc_app)
    _add_user_data(rpc_app)
    before_a = {
        model.__name__: _count(rpc_app, model, model.save_import_id == IMPORT_ID)
        for model in (SavePlayerSnapshot, FieldQuality)
    }
    original_file = rpc_app.saves.require(SECOND_ID).file_name
    assert original_file == "second.fm"

    result = dispatch(rpc_app, "save.delete", {"import_id": SECOND_ID})

    assert result["import_id"] == SECOND_ID
    assert result["deleted"] is True
    assert result["removed"] == {
        "players": 2,
        "clubs": 1,
        "nations": 1,
        "snapshots": 3,
        "field_quality_rows": 2,
    }
    assert result["preserved"] == ["shortlist_members", "comparison_presets"]
    assert [item["id"] for item in dispatch(rpc_app, "save.list", {})["imports"]] == [
        IMPORT_ID
    ]
    assert _count(rpc_app, SaveImport) == 1
    assert _count(rpc_app, SaveImport, SaveImport.id == SECOND_ID) == 0
    assert _count(rpc_app, SavePlayerSnapshot, SavePlayerSnapshot.save_import_id == SECOND_ID) == 0
    assert _count(rpc_app, FieldQuality, FieldQuality.save_import_id == SECOND_ID) == 0
    assert _count(rpc_app, Player, Player.player_uid.in_([2001, 2002])) == 0
    assert _count(rpc_app, Club, Club.club_uid == 9101) == 0
    assert _count(rpc_app, Nation, Nation.nation_id == 12) == 0

    # A shared identity and its directory rows survive for import A. Import A is
    # untouched, including its snapshot and quality rows.
    assert rpc_app.saves.require(IMPORT_ID).counts.players == len(PLAYERS)
    assert _count(rpc_app, Player, Player.player_uid == 1001) == 1
    assert _count(rpc_app, Club, Club.club_uid == 9001) == 1
    assert _count(rpc_app, Nation, Nation.nation_id == 10) == 1
    assert before_a == {
        "SavePlayerSnapshot": len(PLAYERS),
        "FieldQuality": _count(rpc_app, FieldQuality, FieldQuality.save_import_id == IMPORT_ID),
    }
    # User-authored data is kept. The membership intentionally shows the
    # documented orphan state (name is None) instead of cascading user data.
    shortlists = dispatch(rpc_app, "shortlist.list", {"include_members": True})
    members = shortlists["shortlists"][0]["members"]
    assert [(m["player_uid"], m["name"], m["note"]) for m in members] == [
        (2001, None, "user note")
    ]
    presets = dispatch(rpc_app, "comparison_preset.list", {})
    assert presets["presets"][0]["save_import_id"] == SECOND_ID


def test_last_import_cannot_be_deleted(rpc_app) -> None:
    with pytest.raises(ConflictError, match="last import"):
        dispatch(rpc_app, "save.delete", {"import_id": IMPORT_ID})
    assert _count(rpc_app, SaveImport) == 1
    assert _count(rpc_app, SavePlayerSnapshot, SavePlayerSnapshot.save_import_id == IMPORT_ID) == 6
    assert _count(rpc_app, FieldQuality, FieldQuality.save_import_id == IMPORT_ID) > 0


def test_running_or_missing_import_cannot_be_deleted(rpc_app) -> None:
    _add_second_import(rpc_app, status="running")
    with pytest.raises(ConflictError, match="running"):
        dispatch(rpc_app, "save.delete", {"import_id": SECOND_ID})
    with pytest.raises(RecordNotFoundError, match="not found"):
        dispatch(rpc_app, "save.delete", {"import_id": "missing-import"})
    assert _count(rpc_app, SaveImport) == 2
    assert _count(rpc_app, SavePlayerSnapshot, SavePlayerSnapshot.save_import_id == SECOND_ID) == 3


def test_delete_database_failure_rolls_back_all_changes(rpc_app) -> None:
    _add_second_import(rpc_app)
    with rpc_app.session_factory() as session, session.begin():
        assert session.execute(text("PRAGMA foreign_keys")).scalar_one() == 1
        session.execute(
            text(
                "CREATE TRIGGER fail_player_delete BEFORE DELETE ON players "
                "BEGIN SELECT RAISE(ABORT, 'forced player delete failure'); END"
            )
        )
    try:
        with pytest.raises(IntegrityError, match="forced player delete failure"):
            dispatch(rpc_app, "save.delete", {"import_id": SECOND_ID})
    finally:
        with rpc_app.session_factory() as session, session.begin():
            session.execute(text("DROP TRIGGER fail_player_delete"))

    assert _count(rpc_app, SaveImport) == 2
    assert _count(rpc_app, SavePlayerSnapshot, SavePlayerSnapshot.save_import_id == SECOND_ID) == 3
    assert _count(rpc_app, FieldQuality, FieldQuality.save_import_id == SECOND_ID) == 2
    assert _count(rpc_app, Player, Player.player_uid.in_([2001, 2002])) == 2
    assert _count(rpc_app, Club, Club.club_uid == 9101) == 1
    assert _count(rpc_app, Nation, Nation.nation_id == 12) == 1


@pytest.mark.parametrize("params", [{}, {"import_id": ""}, {"import_id": 42}])
def test_delete_params_are_strict(rpc_app, params) -> None:
    from pydantic import ValidationError

    with pytest.raises(ValidationError):
        dispatch(rpc_app, "save.delete", params)
