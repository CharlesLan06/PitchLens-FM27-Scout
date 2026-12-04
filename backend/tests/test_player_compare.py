"""player.compare: engine delegation, weights, roles, missing/unverified marks."""

from __future__ import annotations

import pytest

from pitchlens_backend.repositories.errors import RecordNotFoundError
from rpc_support import IMPORT_ID, dispatch


def _compare(app, uids, **extra) -> dict:
    params = {"import_id": IMPORT_ID, "player_uids": uids}
    params.update(extra)
    return dispatch(app, "player.compare", params)


def test_basic_comparison_payload(rpc_app) -> None:
    data = _compare(rpc_app, [1001, 1003])
    assert [head["player_uid"] for head in data["players"]] == [1001, 1003]
    assert data["baseline_uid"] == 1001
    assert len(data["metrics"]) == 52
    metric = data["metrics"][0]
    assert set(metric) == {
        "key",
        "label",
        "group",
        "unit",
        "values",
        "statuses",
        "baseline_deltas",
        "spread",
        "leader_uids",
        "low_uids",
    }
    assert set(metric["values"]) == {"1001", "1003"}
    assert set(metric["statuses"]) == {"1001", "1003"}

    # CA/PA always unconfirmed; attributes stay verified (no snapshot downgrade).
    ability = data["ability"]["1001"]
    assert ability["ca"]["status"] == "unconfirmed"
    assert ability["pa"]["status"] == "unconfirmed"
    assert all(status == "verified" for status in metric["statuses"].values())

    assert data["weighting"]["source"] == "equal"
    assert set(data["scores"]) == {"1001", "1003"}
    score = data["scores"]["1001"]
    assert 0.0 <= score["score_0_20"] <= 20.0
    assert score["coverage"] == pytest.approx(1.0)
    assert data["elapsed_ms"] >= 0
    assert data["players"][0]["nation_label"] == "#10"


def test_custom_weights(rpc_app) -> None:
    data = _compare(rpc_app, [1001, 1003], weights={"finishing": 1.0, "passing": 3.0})
    assert data["weighting"]["source"] == "custom"
    assert data["weighting"]["weights"]["finishing"] == pytest.approx(0.25)
    assert data["weighting"]["weights"]["passing"] == pytest.approx(0.75)


def test_role_profile_weighting(rpc_app) -> None:
    data = _compare(rpc_app, [1002, 1004], role_profile="striker")
    assert data["weighting"]["source"] == "role_profile"
    assert data["weighting"]["profile_code"] == "striker"
    assert sum(data["weighting"]["weights"].values()) == pytest.approx(1.0)


def test_missing_attribute_is_reported_per_player(rpc_app) -> None:
    data = _compare(rpc_app, [1001, 1006])
    metrics = {metric["key"]: metric for metric in data["metrics"]}
    finishing = metrics["finishing"]
    assert finishing["values"]["1006"] is None
    assert finishing["statuses"]["1006"] == "missing"
    assert data["missing_fields"]["finishing"] == ["1006"]
    assert "finishing" in data["scores"]["1006"]["missing"]
    assert any("missing" in warning for warning in data["warnings"])


def test_snapshot_attributes_not_downgraded(rpc_app) -> None:
    data = _compare(rpc_app, [1001, 1003])
    # Snapshot quality is "unconfirmed", but field-level evidence stays verified.
    assert data["players"] and data["metrics"][0]["statuses"]["1001"] == "verified"
    assert data["unverified_fields"] == {}


def test_player_count_bounds(rpc_app) -> None:
    _compare(rpc_app, [1001, 1002, 1003, 1004, 1005, 1006])
    with pytest.raises(ValueError):
        _compare(rpc_app, [1001])
    with pytest.raises(ValueError):
        _compare(rpc_app, [1001, 1002, 1003, 1004, 1005, 1006, 1001])
    with pytest.raises(ValueError):
        _compare(rpc_app, [1001, 1001])


def test_weight_sources_are_exclusive(rpc_app) -> None:
    with pytest.raises(ValueError):
        _compare(
            rpc_app, [1001, 1002], weights={"finishing": 1.0}, role_profile="striker"
        )
    with pytest.raises(ValueError):
        _compare(rpc_app, [1001, 1002], weights={"not_an_attribute": 1.0})
    with pytest.raises(ValueError):
        _compare(rpc_app, [1001, 1002], role_profile="no_such_role")


def test_unknown_player_is_not_found(rpc_app) -> None:
    with pytest.raises(RecordNotFoundError):
        _compare(rpc_app, [1001, 999999])
