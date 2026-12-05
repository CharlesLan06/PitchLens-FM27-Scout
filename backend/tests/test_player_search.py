"""player.search: shape, pagination, filters, nation fallback, performance guard."""

from __future__ import annotations

import pytest

from pitchlens_backend.repositories.errors import RecordNotFoundError
from pitchlens_backend.schemas.rpc import MAX_PAGE_SIZE, PlayerSearchParams
from rpc_support import IMPORT_ID, dispatch


def _search(app, **params) -> dict:
    params.setdefault("import_id", IMPORT_ID)
    return dispatch(app, "player.search", params)


def test_returns_only_table_fields(rpc_app) -> None:
    data = _search(rpc_app)
    assert data["total"] == 6
    assert data["import_id"] == IMPORT_ID
    item = data["items"][0]
    assert set(item) == {
        "player_uid",
        "name",
        "age",
        "nation",
        "club",
        "position",
        "ability",
        "quality_status",
    }
    # Heavy per-attribute payload stays out of list responses.
    assert "attributes" not in item
    assert data["warnings"]  # nation names unavailable -> explained, not silent


def test_pagination(rpc_app) -> None:
    data = _search(rpc_app, page=2, page_size=2)
    assert data["total"] == 6
    assert data["page"] == 2
    assert data["page_size"] == 2
    assert data["page_count"] == 3
    assert [item["name"] for item in data["items"]] == ["Carlos Calm", "Diego Dash"]

    last = _search(rpc_app, page=3, page_size=2)
    assert [item["name"] for item in last["items"]] == ["Emil Echo", "Felix Frost"]

    empty = _search(rpc_app, page=9, page_size=2)
    assert empty["items"] == []
    assert empty["total"] == 6


def test_query_is_case_insensitive(rpc_app) -> None:
    assert [item["name"] for item in _search(rpc_app, query="BOLT")["items"]] == [
        "Bruno Bolt"
    ]
    assert _search(rpc_app, query="zzz")["total"] == 0
    # LIKE wildcards are escaped, not interpreted.
    assert _search(rpc_app, query="%")["total"] == 0


def test_age_range(rpc_app) -> None:
    data = _search(rpc_app, age_min=30)
    assert {item["name"] for item in data["items"]} == {"Carlos Calm", "Felix Frost"}
    data = _search(rpc_app, age_min=20, age_max=25)
    assert {item["name"] for item in data["items"]} == {"Aaron Anchor", "Emil Echo"}


def test_position_and_group_filters(rpc_app) -> None:
    assert [item["name"] for item in _search(rpc_app, positions=["STC"])["items"]] == [
        "Bruno Bolt"
    ]
    # AMC is only an accomplished position for Carlos: exercises ratings JSON.
    assert [item["name"] for item in _search(rpc_app, positions=["AMC"])["items"]] == [
        "Carlos Calm"
    ]
    keepers = _search(rpc_app, position_groups=["goalkeeper"])
    assert [item["name"] for item in keepers["items"]] == ["Emil Echo"]


def test_club_nation_and_ability_filters(rpc_app) -> None:
    alpha = _search(rpc_app, club_name="alpha")
    assert {item["name"] for item in alpha["items"]} == {"Aaron Anchor", "Diego Dash"}
    club = _search(rpc_app, club_ids=[9002])
    assert {item["name"] for item in club["items"]} == {"Bruno Bolt", "Emil Echo"}
    nation = _search(rpc_app, nation_ids=[11])
    assert {item["name"] for item in nation["items"]} == {
        "Bruno Bolt",
        "Diego Dash",
        "Felix Frost",
    }
    strong = _search(rpc_app, ca_min=140)
    assert {item["name"] for item in strong["items"]} == {
        "Aaron Anchor",
        "Carlos Calm",
        "Diego Dash",
    }
    wonderkid = _search(rpc_app, pa_min=180)
    assert [item["name"] for item in wonderkid["items"]] == ["Bruno Bolt"]


def test_nation_name_filter_uses_resolved_map(rpc_app_named) -> None:
    brazil = _search(rpc_app_named, nation_name="bra")
    assert {item["name"] for item in brazil["items"]} == {
        "Bruno Bolt",
        "Diego Dash",
        "Felix Frost",
    }


def test_sort_orders(rpc_app) -> None:
    by_ca = _search(rpc_app, sort_by="ca", sort_dir="desc")
    assert by_ca["items"][0]["name"] == "Carlos Calm"
    by_age = _search(rpc_app, sort_by="age", sort_dir="asc")
    assert [item["age"] for item in by_age["items"]] == [19, 22, 24, 27, 31, 35]


def test_nation_placeholder_when_name_missing(rpc_app) -> None:
    item = _search(rpc_app, query="aaron")["items"][0]
    assert item["nation"]["name"] is None
    assert item["nation"]["label"] == "#10"
    assert item["nation"]["status"] == "missing"
    assert item["nation"]["label"] != ""


def test_nation_placeholder_filter(rpc_app) -> None:
    data = _search(rpc_app, nation_name="#10")
    assert data["total"] == 3
    assert {item["nation"]["label"] for item in data["items"]} == {"#10"}
    # Without the "#" the term is still a name search, not an id.
    assert _search(rpc_app, nation_name="10")["total"] == 0


def test_nation_label_when_map_resolved(rpc_app_named) -> None:
    item = _search(rpc_app_named, query="aaron")["items"][0]
    assert item["nation"]["name"] == "England"
    assert item["nation"]["label"] == "England"
    assert item["nation"]["status"] == "verified"


def test_unknown_import_is_not_found(rpc_app) -> None:
    with pytest.raises(RecordNotFoundError):
        _search(rpc_app, import_id="no-such-import")


def test_page_size_bounds() -> None:
    base = {"import_id": IMPORT_ID}
    assert PlayerSearchParams.model_validate({**base, "page_size": MAX_PAGE_SIZE})
    with pytest.raises(ValueError):
        PlayerSearchParams.model_validate({**base, "page_size": MAX_PAGE_SIZE + 1})
    with pytest.raises(ValueError):
        PlayerSearchParams.model_validate({**base, "page_size": 0})


def test_filter_ranges_validated() -> None:
    with pytest.raises(ValueError):
        PlayerSearchParams.model_validate(
            {"import_id": IMPORT_ID, "ca_min": 100, "ca_max": 50}
        )
    with pytest.raises(ValueError):
        PlayerSearchParams.model_validate({"import_id": IMPORT_ID, "positions": ["XX"]})
