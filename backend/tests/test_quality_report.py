"""Gate 1 evidence must stay linked to the Task 2A field contract."""

from __future__ import annotations

import json
from pathlib import Path

from pitchlens_backend.schemas.player import ATTRIBUTE_NAMES

DOCS = Path(__file__).resolve().parents[2] / "docs"
REPORT = DOCS / "data_quality_report.json"


def test_report_lists_all_52_attributes_and_they_are_verified():
    data = json.loads(REPORT.read_text(encoding="utf-8"))
    contract = data["task_2a_contract"]

    assert contract["attribute_count"] == 52
    assert contract["attribute_field_names"] == [
        f"attributes.{name}" for name in ATTRIBUTE_NAMES
    ]
    assert len(set(contract["attribute_field_names"])) == 52
    assert contract["unconfirmed_attribute_names"] == []
    assert all(item["status"] == "verified" for item in contract["attributes"])
    assert not any(item["in_unconfirmed_list"] for item in contract["attributes"])


def test_report_uses_four_state_quality_enum():
    data = json.loads(REPORT.read_text(encoding="utf-8"))
    contract = data["task_2a_contract"]
    assert contract["field_quality_status_enum"] == [
        "verified",
        "unconfirmed",
        "missing",
        "not_applicable",
    ]
    range_code = contract["missing_vs_not_applicable"]["ability.potential_range_code"]
    assert range_code["status"] == "not_applicable"
    assert range_code["gate_1_status"] == "missing"


def test_report_summary_matches_four_state_reclassification():
    data = json.loads(REPORT.read_text(encoding="utf-8"))
    assert data["summary"] == {
        "verified": 87,
        "unconfirmed": 45,
        "missing": 0,
        "not_applicable": 1,
    }
    entry = next(
        item
        for item in data["fields"]
        if item["field"] == "ability.potential_range_code"
    )
    assert entry["status"] == "not_applicable"
