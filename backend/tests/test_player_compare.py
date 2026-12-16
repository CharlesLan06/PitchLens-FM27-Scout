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
        "min_value",
        "max_value",
        "mean",
        "ranks",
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


def test_metric_stats_come_from_backend_and_exclude_missing(rpc_app) -> None:
    data = _compare(rpc_app, [1001, 1003])
    metric = data["metrics"][0]
    first = metric["values"]["1001"]
    second = metric["values"]["1003"]
    assert metric["min_value"] == min(first, second)
    assert metric["max_value"] == max(first, second)
    assert metric["mean"] == pytest.approx((first + second) / 2)
    assert metric["spread"] == max(first, second) - min(first, second)
    assert metric["ranks"] == {"1001": 2, "1003": 1}

    with_missing = _compare(rpc_app, [1001, 1006])
    finishing = next(row for row in with_missing["metrics"] if row["key"] == "finishing")
    assert finishing["values"]["1006"] is None
    only_value = finishing["values"]["1001"]
    assert finishing["min_value"] == only_value
    assert finishing["max_value"] == only_value
    assert finishing["mean"] == pytest.approx(float(only_value))
    assert finishing["ranks"] == {"1001": 1}


def test_attribute_grouping_comes_from_backend(rpc_app) -> None:
    data = _compare(rpc_app, [1001, 1003])
    groups = data["attribute_groups"]
    assert [group["id"] for group in groups] == [
        "technical",
        "mental",
        "physical",
        "goalkeeping",
        "hidden",
    ]
    by_key = {metric["key"]: metric for metric in data["metrics"]}
    grouped_keys = [key for group in groups for key in group["metrics"]]
    assert len(grouped_keys) == len(set(grouped_keys)) == 52
    assert set(grouped_keys) == set(by_key)
    for group in groups:
        expected = [metric["key"] for metric in data["metrics"] if metric["group"] == group["id"]]
        assert group["metrics"] == expected


def test_comparison_includes_all_position_scores_and_keeps_missing(rpc_app) -> None:
    data = _compare(rpc_app, [1001, 1006])
    assert set(data["position_scores"]) == {"1001", "1006"}
    for rows in data["position_scores"].values():
        assert len(rows) == 15
    anchor = data["position_scores"]["1001"]
    assert all(row["score_0_20"] is not None for row in anchor)
    assert all(0.0 <= row["score_0_20"] <= 20.0 for row in anchor)
    assert all(row["status"] == "verified" for row in anchor)

    frost = {row["code"]: row for row in data["position_scores"]["1006"]}
    # Finishing is missing for 1006, so an STC score that needs it cannot exist.
    assert frost["STC"]["score_0_20"] is None
    assert frost["STC"]["status"] == "missing"
    assert "finishing" in frost["STC"]["missing"]
    # The same missing input must not poison a profile that does not need it.
    assert frost["GK"]["score_0_20"] is not None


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
