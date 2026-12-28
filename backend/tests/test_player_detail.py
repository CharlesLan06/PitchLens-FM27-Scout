"""player.get: per-field statuses and attribute flattening (grouped storage)."""

from __future__ import annotations

from pitchlens_backend.schemas.player import (
    ATTRIBUTE_GROUPS,
    ATTRIBUTE_NAMES,
    flatten_attribute_mapping,
    grouped_attribute_mapping,
)
from rpc_support import IMPORT_ID, attributes_for, dispatch


def _get(app, player_uid: int) -> dict:
    return dispatch(app, "player.get", {"player_uid": player_uid, "import_id": IMPORT_ID})


def test_attribute_mapping_round_trip() -> None:
    flat = attributes_for(14)
    grouped = grouped_attribute_mapping(flat)
    assert set(grouped) == set(ATTRIBUTE_GROUPS)
    assert flatten_attribute_mapping(grouped) == flat
    # Flat fixtures are still accepted (older rows / tests).
    assert flatten_attribute_mapping(flat) == flat
    assert flatten_attribute_mapping(None) == {}


def test_detail_returns_all_52_attributes_with_values(rpc_app) -> None:
    data = _get(rpc_app, 1001)
    expected = attributes_for(14)
    assert set(data["attributes"]) == set(ATTRIBUTE_NAMES)
    for name, value in expected.items():
        field = data["attributes"][name]
        assert field["value"] == value, name
        assert field["status"] == "verified", name
    assert data["data_quality"]["snapshot_status"] == "unconfirmed"
    assert data["ability"]["current"]["status"] == "unconfirmed"
    assert data["positions"]["primary_position"]["value"] == "DC"


def test_missing_attribute_stays_missing(rpc_app) -> None:
    data = _get(rpc_app, 1006)  # finishing deliberately None
    finishing = data["attributes"]["finishing"]
    assert finishing["value"] is None
    assert finishing["status"] == "missing"
    assert "attributes.finishing" in data["missing_fields"]


def test_filters_do_not_downgrade_attributes(rpc_app) -> None:
    """Snapshot-level unconfirmed must not leak into the 52 attribute fields."""
    data = _get(rpc_app, 1003)
    statuses = {field["status"] for field in data["attributes"].values()}
    assert statuses == {"verified"}
    unverified = set(data["unverified_fields"])
    assert {"ability.current", "ability.potential"} <= unverified
    assert not any(field.startswith("attributes.") for field in unverified)


def test_contract_not_applicable_when_absent(rpc_app) -> None:
    data = _get(rpc_app, 1005)  # goalkeeper without contract payload
    assert data["contract"] is None
    assert data["contract_status"] == "not_applicable"


def test_contract_end_is_exposed_from_canonical_expiry_with_evidence(rpc_app) -> None:
    data = _get(rpc_app, 1001)
    expiry = data["contract"]["expiry"]
    assert expiry["value"] == "2027-06-30"
    assert expiry["status"] == "verified"
    assert "contract.end" not in data["contract"]
    # Raw stored units are not presented as verified game currency.
    assert data["contract"]["wage"]["value"] == 11_001
    assert data["contract"]["wage"]["status"] == "unconfirmed"
    assert data["contract"]["value"]["status"] == "unconfirmed"
    # Unknown/unconfirmed financial fields keep the mixed summary unconfirmed.
    assert data["contract_status"] == "unconfirmed"


def test_contract_coded_values_and_not_for_sale_state_are_exposed(rpc_app) -> None:
    data = _get(rpc_app, 1004)
    contract = data["contract"]
    # Coded fmsave values keep their object shape for the UI to decode.
    assert contract["squad_status"]["value"] == {"label": "star_player", "raw": 1}
    assert contract["kind"]["value"] == {"label": "full_time", "raw": 1}
    # The 300M sentinel is published data ("not for sale"), never a missing value.
    value = contract["value"]
    assert value["value"] is None
    assert value["value_state"] == "placeholder"
    assert value["status"] == "unconfirmed"
    assert "not for sale" in value["note"]
    assert "contract.value" not in data["missing_fields"]


def test_identity_statuses_are_backend_driven(rpc_app) -> None:
    data = _get(rpc_app, 1001)
    statuses = data["data_quality"]["field_statuses"]
    assert statuses["unique_id"] == "unconfirmed"
    assert statuses["age"] == "unconfirmed"
    assert statuses["club_name"] == "unconfirmed"


def test_unknown_player_is_not_found(rpc_app) -> None:
    from pitchlens_backend.repositories.errors import RecordNotFoundError

    try:
        _get(rpc_app, 999999)
    except RecordNotFoundError as exc:
        assert exc.resource == "player"
    else:  # pragma: no cover
        raise AssertionError("expected RecordNotFoundError")
