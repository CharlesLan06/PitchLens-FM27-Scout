"""Exact ``entity_uid`` scoping for field_quality lookups.

The aggregate row (``entity_uid='*'``) is contract-level evidence and must never
be returned as if it belonged to one player.  These tests seed both a concrete
row and the aggregate row for the same field and assert the repository separates
them at the SQL level.
"""

from __future__ import annotations

from pitchlens_backend.database.models import FieldQuality
from rpc_support import IMPORT_ID, dispatch


def _add_concrete_finishing(app) -> None:
    with app.session_factory() as session, session.begin():
        session.add(
            FieldQuality(
                save_import_id=IMPORT_ID,
                entity_type="player",
                entity_uid="1001",
                field_name="attributes.finishing",
                status="unconfirmed",
                note="per-player evidence",
            )
        )


def test_quality_rows_filters_entity_uid_in_sql(rpc_app) -> None:
    _add_concrete_finishing(rpc_app)
    concrete = rpc_app.players.quality_rows(
        IMPORT_ID, entity_type="player", entity_uid="1001"
    )
    assert [(row["field_name"], row["status"]) for row in concrete] == [
        ("attributes.finishing", "unconfirmed")
    ]
    aggregate = rpc_app.players.quality_rows(
        IMPORT_ID, entity_type="player", entity_uid="*"
    )
    assert {row["entity_uid"] for row in aggregate} == {"*"}
    # 52 attributes + CA + PA + positions + 7 contract fields.
    assert len(aggregate) == 62


def test_aggregate_and_player_quality_do_not_leak(rpc_app) -> None:
    _add_concrete_finishing(rpc_app)
    aggregate = rpc_app.players.aggregate_player_quality(IMPORT_ID)
    # The aggregate contract row still owns the verified 52-attribute evidence.
    assert aggregate["attributes.finishing"][0] == "verified"
    assert aggregate["attributes.pace"][0] == "verified"

    per_player = rpc_app.players.player_field_quality(IMPORT_ID, 1001)
    assert per_player == {
        "attributes.finishing": ("unconfirmed", "per-player evidence")
    }
    # Aggregate-only fields are absent from the per-player mapping.
    assert "attributes.pace" not in per_player

    other = rpc_app.players.player_field_quality(IMPORT_ID, 1002)
    assert other == {}


def test_player_get_uses_only_concrete_evidence(rpc_app) -> None:
    _add_concrete_finishing(rpc_app)
    overridden = dispatch(
        rpc_app, "player.get", {"player_uid": 1001, "import_id": IMPORT_ID}
    )
    assert overridden["attributes"]["finishing"]["status"] == "unconfirmed"
    # Other attributes still fall back to the aggregate verified evidence.
    assert overridden["attributes"]["pace"]["status"] == "verified"

    untouched = dispatch(
        rpc_app, "player.get", {"player_uid": 1002, "import_id": IMPORT_ID}
    )
    assert untouched["attributes"]["finishing"]["status"] == "verified"
