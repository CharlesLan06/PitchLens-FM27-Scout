"""My Club / tactics catalogue: positions, phase roles, formations and squads."""

from __future__ import annotations

import pytest

from pitchlens_backend.engines.tactics_catalog import (
    CLASSIC_FORMATIONS,
    FM26_PRESET_FORMATIONS,
    FORMATION_BY_ID,
    FORMATIONS,
    IN_POSSESSION_ROLES,
    OUT_OF_POSSESSION_ROLES,
    PHASE_IP,
    PHASE_OOP,
    POSITIONS,
    ROLES,
    allowed_roles_for_formation,
)
from pitchlens_backend.engines.tactics_scoring import (
    POSITION_FIT_SOURCE_SAVE,
    build_position_fit,
    role_weights,
    score_role_fit,
)
from pitchlens_backend.repositories.errors import RecordNotFoundError
from pitchlens_backend.schemas.player import ATTRIBUTE_NAMES
from rpc_support import IMPORT_ID, dispatch


# -- catalogue ---------------------------------------------------------------


def test_catalog_counts_and_meta(rpc_app) -> None:
    data = dispatch(rpc_app, "tactics.catalog", {})
    assert data["meta"]["position_count"] == 15
    assert data["meta"]["formation_position_count"] == 14
    assert data["meta"]["legacy_positions"] == ["SW"]
    assert data["meta"]["ip_role_count"] == 40
    assert data["meta"]["oop_role_count"] == 39
    assert data["meta"]["formation_count"] == 30
    assert data["meta"]["fm26_formation_count"] == 12
    assert data["meta"]["classic_formation_count"] == 18
    assert len(data["positions"]) == 15
    assert len(data["roles"]) == 79
    assert len(data["formations"]) == 30
    assert len(IN_POSSESSION_ROLES) == 40
    assert len(OUT_OF_POSSESSION_ROLES) == 39
    assert len(FM26_PRESET_FORMATIONS) == 12
    assert len(CLASSIC_FORMATIONS) == 18
    assert {role.phase for role in ROLES} == {PHASE_IP, PHASE_OOP}
    assert len({role.key for role in ROLES}) == 79
    assert "SW" in {position.code for position in POSITIONS}
    sw = next(position for position in POSITIONS if position.code == "SW")
    assert sw.in_formation is False
    assert sw.slot_group is None


def test_every_role_is_used_somewhere_and_every_slot_has_roles() -> None:
    used: set[str] = set()
    for formation in FORMATIONS:
        assert len(formation.slots) == 11
        for phase in (PHASE_IP, PHASE_OOP):
            allowed = allowed_roles_for_formation(formation, phase)
            for slot in formation.slots:
                keys = allowed[slot.id]
                assert keys, f"{formation.id}/{slot.id}/{phase} has no roles"
                used.update(keys)
        for slot in formation.slots:
            assert slot.position in {p.code for p in POSITIONS if p.in_formation}
            assert 0 <= slot.x <= 100 and 0 <= slot.y <= 100
    assert used == {role.key for role in ROLES}

    first_parts = {
        formation.name.split("-")[0] for formation in FM26_PRESET_FORMATIONS
    }
    assert {"3", "4", "5"} <= first_parts
    assert len({formation.id for formation in FORMATIONS}) == 30


def test_shape_dependent_role_eligibility() -> None:
    single_dm = FORMATION_BY_ID["fm26_4_3_3_dm_wide"]
    single_ip = allowed_roles_for_formation(single_dm, PHASE_IP)
    single_oop = allowed_roles_for_formation(single_dm, PHASE_OOP)
    assert "ip:defensive_midfielder" in single_ip["DM"]
    assert "ip:box_to_box_midfielder" not in single_ip["DM"]
    assert "ip:box_to_box_playmaker" not in single_ip["DM"]
    assert "oop:pressing_defensive_midfielder" not in single_oop["DM"]
    assert "oop:wide_covering_defensive_midfielder" not in single_oop["DM"]

    double_dm = FORMATION_BY_ID["fm26_4_2_3_1_dm_wide"]
    double_ip = allowed_roles_for_formation(double_dm, PHASE_IP)
    double_oop = allowed_roles_for_formation(double_dm, PHASE_OOP)
    assert "ip:box_to_box_midfielder" in double_ip["DML"]
    assert "ip:box_to_box_playmaker" in double_ip["DMR"]
    assert "oop:pressing_defensive_midfielder" in double_oop["DML"]
    assert "oop:wide_covering_defensive_midfielder" in double_oop["DMR"]

    # A single DM in a classic diamond must not offer double-pivot roles.
    diamond_ip = allowed_roles_for_formation(
        FORMATION_BY_ID["fm26_4_4_2_diamond_narrow"], PHASE_IP
    )
    assert "ip:box_to_box_midfielder" not in diamond_ip["DM"]

    # Wide centre-back roles only exist for outer centre-backs in a back three.
    back_three = FORMATION_BY_ID["fm26_3_2_4_1"]
    three_ip = allowed_roles_for_formation(back_three, PHASE_IP)
    assert "ip:wide_centre_back" in three_ip["DCL"]
    assert "ip:overlapping_centre_back" in three_ip["DCR"]
    assert "ip:wide_centre_back" not in three_ip["DC"]
    assert "ip:wide_centre_back" not in double_ip["DCL"]

    three_oop = allowed_roles_for_formation(back_three, PHASE_OOP)
    assert "oop:stopping_wide_centre_back" in three_oop["DCL"]
    assert "oop:covering_wide_centre_back" in three_oop["DCR"]
    assert "oop:covering_wide_centre_back" not in three_oop["DC"]


def test_wide_roles_and_striker_pair_requirements() -> None:
    classic_433 = allowed_roles_for_formation(FORMATION_BY_ID["classic_4_3_3"], PHASE_IP)
    assert "ip:wide_central_midfielder" in classic_433["MCL"]
    assert "ip:wide_central_midfielder" not in classic_433["MC"]
    classic_oop = allowed_roles_for_formation(FORMATION_BY_ID["classic_4_3_3"], PHASE_OOP)
    assert "oop:wide_covering_central_midfielder" in classic_oop["MCL"]
    assert "oop:wide_covering_central_midfielder" not in classic_oop["MC"]
    wide_mid_433 = FORMATION_BY_ID["fm26_4_3_3_dm_wide"]
    wide_oop = allowed_roles_for_formation(wide_mid_433, PHASE_OOP)
    wide_ip = allowed_roles_for_formation(wide_mid_433, PHASE_IP)
    assert "ip:wide_central_midfielder" in wide_ip["MCL"]
    assert "oop:wide_covering_central_midfielder" in wide_oop["MCR"]

    # Splitting outlet roles need two players in that line.
    single = FORMATION_BY_ID["fm26_4_2_3_1_dm_wide"]
    single_oop = allowed_roles_for_formation(single, PHASE_OOP)
    assert "oop:splitting_outlet_attacking_midfielder" not in single_oop["AMC"]
    assert "oop:splitting_outlet_centre_forward" not in single_oop["STC"]
    back_three = FORMATION_BY_ID["fm26_3_2_4_1"]
    back_three_ip = allowed_roles_for_formation(back_three, PHASE_IP)
    back_three_oop = allowed_roles_for_formation(back_three, PHASE_OOP)
    assert "ip:channel_midfielder" in back_three_ip["AMCL"]
    assert "oop:splitting_outlet_attacking_midfielder" in back_three_oop["AMCL"]
    assert "oop:splitting_outlet_attacking_midfielder" in back_three_oop["AMCR"]
    two_st = allowed_roles_for_formation(FORMATION_BY_ID["fm26_4_2_4_dm_wide"], PHASE_OOP)
    assert "oop:splitting_outlet_centre_forward" in two_st["STL"]
    assert "oop:splitting_outlet_centre_forward" not in two_st["AML"]


def test_role_weight_blending_and_scoring_are_coverage_aware() -> None:
    for role in ROLES:
        weights = role_weights(role.key)
        assert pytest.approx(sum(weights.values()), abs=1e-9) == 1.0
    role = next(item for item in ROLES if item.key == "ip:ball_playing_centre_back")
    attrs = {name: 12 for name in role_weights(role.key)}
    full = score_role_fit(role, attrs, {})
    assert full["score_0_20"] == pytest.approx(12.0, abs=0.01)
    assert full["coverage"] == pytest.approx(1.0, abs=1e-4)
    assert full["status"] == "unconfirmed"
    # Removing half the weighted attributes must lower coverage, not score 0.
    keys = list(role_weights(role.key))
    partial = dict(attrs)
    for key in keys[: len(keys) // 2]:
        partial[key] = None
    result = score_role_fit(role, partial, {key: "missing" for key in keys[: len(keys) // 2]})
    assert result["score_0_20"] == pytest.approx(12.0, abs=0.01)
    assert result["coverage"] < 1.0
    none = score_role_fit(role, {name: None for name in keys}, {name: "missing" for name in keys})
    assert none["score_0_20"] is None
    assert none["status"] == "missing"


def test_position_fit_prefers_save_rating_and_falls_back_to_editorial() -> None:
    attrs = {name: 13 for name in ATTRIBUTE_NAMES}
    raw = {"ratings": {"dc": 17, "stc": 4}, "natural": ["DC"], "accomplished": ["STC"]}
    fit = build_position_fit(raw, attrs, {})
    assert fit["DC"]["score_0_20"] == 17.0
    assert fit["DC"]["source"] == POSITION_FIT_SOURCE_SAVE
    assert fit["DC"]["natural"] is True
    assert fit["STC"]["score_0_20"] == 4.0
    assert fit["STC"]["natural"] is False
    assert fit["STC"]["accomplished"] is True
    # GK is absent from raw ratings: fall back to the editorial position score.
    assert fit["GK"]["source"] == "editorial_position_score"
    assert fit["GK"]["score_0_20"] is not None
    assert fit["GK"]["raw_rating"] is None
    # A rating outside 1..20 is not trusted as save data.
    bad = build_position_fit({"ratings": {"dc": 0}}, attrs, {})
    assert bad["DC"]["source"] == "editorial_position_score"


# -- club.search / club.squad ------------------------------------------------


def test_club_search_empty_query_returns_player_count_sorted(rpc_app) -> None:
    data = dispatch(rpc_app, "club.search", {"query": ""})
    assert data["import_id"] == IMPORT_ID
    counts = [item["player_count"] for item in data["matches"]]
    assert counts == sorted(counts, reverse=True)
    assert {item["name"] for item in data["matches"]} == {
        "Alpha FC",
        "Beta United",
        "Gamma City",
    }


def test_club_search_matches_name_and_short_name(rpc_app) -> None:
    by_short = dispatch(rpc_app, "club.search", {"query": "alpha"})
    assert by_short["count"] == 1
    assert by_short["matches"][0]["club_uid"] == 9001
    assert by_short["matches"][0]["short_name"] == "Alpha"
    assert by_short["matches"][0]["player_count"] == 2

    by_contains = dispatch(rpc_app, "club.search", {"query": "United"})
    assert [item["club_uid"] for item in by_contains["matches"]] == [9002]

    missing = dispatch(rpc_app, "club.search", {"query": "no such club"})
    assert missing["count"] == 0
    assert missing["matches"] == []


def test_club_squad_returns_players_position_and_role_fit(rpc_app) -> None:
    data = dispatch(rpc_app, "club.squad", {"club_uid": 9001, "import_id": IMPORT_ID})
    assert data["club"]["club_uid"] == 9001
    assert data["club"]["name"] == "Alpha FC"
    assert data["club"]["player_count"] == 2
    players = {player["player_uid"]: player for player in data["players"]}
    assert set(players) == {1001, 1004}
    aaron = players[1001]
    assert aaron["name"] == "Aaron Anchor"
    assert aaron["primary_position"] == "DC"
    assert aaron["position_fit"]["DC"]["score_0_20"] == 20.0
    assert aaron["position_fit"]["DC"]["source"] == POSITION_FIT_SOURCE_SAVE
    assert len(aaron["position_fit"]) == 15
    assert len(aaron["role_fit"]) == 79
    assert aaron["role_fit"]["ip:centre_back"]["score_0_20"] is not None
    assert aaron["nation_label"] == "#10" or aaron["nation_label"] == "10"
    assert data["warnings"] == []

    by_name = dispatch(rpc_app, "club.squad", {"club_name": "Beta United"})
    assert {player["player_uid"] for player in by_name["players"]} == {1002, 1005}


def test_club_squad_by_name_resolves_latest_ready_import(rpc_app) -> None:
    data = dispatch(rpc_app, "club.squad", {"club_name": "Gamma City"})
    assert data["import_id"] == IMPORT_ID
    assert {player["player_uid"] for player in data["players"]} == {1003, 1006}


def test_club_squad_unknown_club_raises_not_found(rpc_app) -> None:
    with pytest.raises(RecordNotFoundError):
        dispatch(rpc_app, "club.squad", {"club_uid": 123456})
    with pytest.raises(ValueError):
        dispatch(rpc_app, "club.squad", {})
