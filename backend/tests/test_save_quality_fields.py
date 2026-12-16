"""Read-only RPC behind the import page's registry field details."""

from __future__ import annotations

import pytest
from pydantic import ValidationError
from sqlalchemy import func, select

from pitchlens_backend.database.models import FieldQuality
from rpc_support import IMPORT_ID, dispatch


def _registry_total(app, status: str) -> int:
    with app.session_factory() as session:
        return int(
            session.scalar(
                select(func.count())
                .select_from(FieldQuality)
                .where(
                    FieldQuality.save_import_id == IMPORT_ID,
                    FieldQuality.entity_uid == "*",
                    FieldQuality.status == status,
                )
            )
            or 0
        )


def test_registry_fields_filter_by_status_and_paginate(rpc_app) -> None:
    first = dispatch(
        rpc_app,
        "save.quality_fields",
        {"import_id": IMPORT_ID, "status": "verified", "limit": 3, "offset": 0},
    )
    second = dispatch(
        rpc_app,
        "save.quality_fields",
        {"import_id": IMPORT_ID, "status": "verified", "limit": 3, "offset": 3},
    )

    assert first["import_id"] == IMPORT_ID
    assert first["scope"] == "registry"
    assert first["status"] == "verified"
    assert first["limit"] == 3 and first["offset"] == 0
    assert first["total"] == _registry_total(rpc_app, "verified") > 3
    assert len(first["items"]) == 3
    assert len(second["items"]) == 3
    assert first["total"] == second["total"]
    assert all(item["status"] == "verified" for item in first["items"] + second["items"])
    first_keys = {(item["entity_type"], item["field_name"]) for item in first["items"]}
    second_keys = {(item["entity_type"], item["field_name"]) for item in second["items"]}
    assert first_keys.isdisjoint(second_keys)
    # Notes are evidence, never synthesized or replaced by a zero.
    assert all(isinstance(item["note"], str) and item["note"] for item in first["items"])


def test_registry_fields_do_not_mix_in_per_entity_evidence(rpc_app) -> None:
    with rpc_app.session_factory() as session, session.begin():
        session.add(
            FieldQuality(
                save_import_id=IMPORT_ID,
                entity_type="player",
                entity_uid="1001",
                field_name="attributes.finishing",
                status="unconfirmed",
                note="per-player evidence must stay in the entity view",
            )
        )
        session.add(
            FieldQuality(
                save_import_id=IMPORT_ID,
                entity_type="nation",
                entity_uid="10",
                field_name="name",
                status="missing",
                note="per-nation evidence must stay in the entity view",
            )
        )

    unconfirmed = dispatch(
        rpc_app,
        "save.quality_fields",
        {"import_id": IMPORT_ID, "status": "unconfirmed", "limit": 50},
    )
    missing = dispatch(
        rpc_app,
        "save.quality_fields",
        {"import_id": IMPORT_ID, "status": "missing", "limit": 50},
    )

    assert unconfirmed["total"] == _registry_total(rpc_app, "unconfirmed")
    assert missing["total"] == _registry_total(rpc_app, "missing")
    assert all(item["note"] != "per-player evidence must stay in the entity view" for item in unconfirmed["items"])
    assert all(item["note"] != "per-nation evidence must stay in the entity view" for item in missing["items"])
    assert all("entity_uid" not in item for item in unconfirmed["items"])


def test_registry_fields_accept_empty_status_page(rpc_app) -> None:
    result = dispatch(
        rpc_app,
        "save.quality_fields",
        {"import_id": IMPORT_ID, "status": "not_applicable", "limit": 10, "offset": 0},
    )
    assert result["items"] == []
    assert result["total"] == _registry_total(rpc_app, "not_applicable")


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 51}, {"offset": -1}, {"status": "bogus"}])
def test_registry_fields_validation_rejects_out_of_contract_queries(rpc_app, params) -> None:
    with pytest.raises(ValidationError):
        dispatch(
            rpc_app,
            "save.quality_fields",
            {"import_id": IMPORT_ID, **params},
        )
