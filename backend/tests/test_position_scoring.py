"""Position-fit scoring: coverage, honesty and backend-only maths."""

from __future__ import annotations

import pytest

from pitchlens_backend.engines.comparison import _build_metric
from pitchlens_backend.engines.position_scoring import (
    BUILTIN_POSITION_PROFILES,
    POSITION_SCORE_SOURCE,
    score_position,
    score_positions,
)
from pitchlens_backend.schemas.player import ATTRIBUTE_NAMES, POSITION_CODES
from rpc_support import IMPORT_ID, dispatch


def _all_attributes(value: int = 12) -> dict[str, int]:
    return {name: value for name in ATTRIBUTE_NAMES}


def _verified() -> dict[str, str]:
    return {name: "verified" for name in ATTRIBUTE_NAMES}


def test_all_fifteen_positions_are_covered_by_editorial_profiles() -> None:
    assert tuple(profile.code for profile in BUILTIN_POSITION_PROFILES) == POSITION_CODES
    for profile in BUILTIN_POSITION_PROFILES:
        weights = profile.normalised_weights()
        assert sum(weights.values()) == pytest.approx(1.0)
        assert set(weights) <= set(ATTRIBUTE_NAMES)
        assert "official" in POSITION_SCORE_SOURCE
        assert "not an official" in POSITION_SCORE_SOURCE
    assert len({profile.code for profile in BUILTIN_POSITION_PROFILES}) == 15


def test_constant_verified_attributes_produce_weighted_score() -> None:
    rows = score_positions(_all_attributes(12), _verified())
    assert [row["code"] for row in rows] == list(POSITION_CODES)
    for row in rows:
        assert row["score_0_20"] == 12.0
        assert row["score_0_100"] == 60.0
        assert row["coverage"] == pytest.approx(1.0)
        assert row["status"] == "verified"
        assert row["missing"] == []
        assert row["unconfirmed"] == []
        assert "not an official" in str(row["source"])


def test_missing_required_attribute_blocks_score_instead_of_renormalising() -> None:
    attributes = _all_attributes(15)
    attributes["finishing"] = None
    stc = score_position("STC", attributes, _verified())
    assert stc["score_0_20"] is None
    assert stc["score_0_100"] is None
    assert stc["status"] == "missing"
    assert stc["missing"] == ["finishing"]
    assert stc["coverage"] < 1.0
    # The value 15 everywhere else must not leak out as an almost-complete score.
    assert score_position("GK", attributes, _verified())["score_0_20"] == 15.0


def test_unconfirmed_required_attribute_keeps_number_and_unconfirmed_mark() -> None:
    statuses = _verified()
    statuses["finishing"] = "unconfirmed"
    stc = score_position("STC", _all_attributes(15), statuses)
    assert stc["score_0_20"] == 15.0
    assert stc["status"] == "unconfirmed"
    assert stc["unconfirmed"] == ["finishing"]
    assert stc["missing"] == []


def test_not_applicable_input_blocks_score_and_is_reported_separately() -> None:
    attributes = _all_attributes(15)
    statuses = _verified()
    attributes["finishing"] = None
    statuses["finishing"] = "not_applicable"
    stc = score_position("STC", attributes, statuses)
    assert stc["score_0_20"] is None
    assert stc["status"] == "missing"
    assert stc["not_applicable"] == ["finishing"]
    assert stc["missing"] == ["finishing"]


def test_value_without_status_is_never_treated_as_verified() -> None:
    attributes = _all_attributes(15)
    attributes["finishing"] = None
    stc = score_position("STC", attributes, {})
    assert stc["score_0_20"] is None
    statuses = _verified()
    statuses.pop("finishing")
    result = score_position("STC", _all_attributes(15), statuses)
    assert result["status"] == "unconfirmed"
    assert "finishing" in result["unconfirmed"]


def test_unknown_position_is_rejected() -> None:
    with pytest.raises(ValueError, match="unknown position code"):
        score_position("XX", _all_attributes(), _verified())


def test_metric_stats_exclude_not_applicable_even_with_numeric_value() -> None:
    metric = _build_metric(
        "finishing",
        "Finishing",
        "technical",
        {"1": 14, "2": None, "3": 99},
        {"1": "verified", "2": "missing", "3": "not_applicable"},
        1,
    )
    assert metric["min_value"] == 14
    assert metric["max_value"] == 14
    assert metric["mean"] == 14.0
    assert metric["spread"] == 0
    assert metric["leader_uids"] == [1]
    assert metric["ranks"] == {"1": 1}


def test_rpc_player_get_includes_position_scores(rpc_app) -> None:
    detail = dispatch(rpc_app, "player.get", {"import_id": IMPORT_ID, "player_uid": 1001})
    assert len(detail["position_scores"]) == 15
    assert {row["code"] for row in detail["position_scores"]} == set(POSITION_CODES)
