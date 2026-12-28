"""Assemble RPC-facing player payloads from snapshot rows.

All status decisions live here so handlers stay thin and the "never downgrade a
verified field because the snapshot is unverified" rule is testable in isolation.
"""

from __future__ import annotations

from typing import Any

from ..schemas.enums import FieldStatus
from ..schemas.player import (
    ATTRIBUTE_NAMES,
    POSITION_CODES,
    flatten_attribute_mapping,
)
from ..parser.mapping import NOT_APPLICABLE_FIELDS
from ..engines.position_scoring import score_positions
from .field_verification import source_label

QualityMap = dict[str, tuple[str, str | None]]

# Status used when the import contract has no explicit evidence row for a field.
_VERIFIED = FieldStatus.VERIFIED
_UNCONFIRMED = FieldStatus.UNCONFIRMED
_MISSING = FieldStatus.MISSING
_NOT_APPLICABLE = FieldStatus.NOT_APPLICABLE

#: Explanations for the transfer-value sentinel states fmsave reports.
VALUE_STATE_NOTES: dict[str, str] = {
    "placeholder": (
        "Save stores the 300,000,000 sentinel instead of a number: the player "
        "is not for sale (Not for Sale)."
    ),
    "zero": "Save stores 0 for this player's transfer value.",
    "unset": "Save has not valued this player yet (unset sentinel).",
}


def nation_view(
    nation_id: int | None,
    name: str | None,
    status: str | FieldStatus = _MISSING,
    note: str | None = None,
) -> dict[str, Any]:
    """Nation reference with an explicit placeholder, never a blank label.

    fmsave does not decode ``nation.name``.  Without an external name map the
    label falls back to ``#<nation_id>`` (or ``Unknown`` if even the id is
    absent) while the status stays ``missing``.
    """
    clean_name = (name or "").strip() or None
    if clean_name is not None:
        label = clean_name
    elif nation_id is not None:
        label = f"#{nation_id}"
    else:
        label = "Unknown"
    field_status = status if isinstance(status, FieldStatus) else FieldStatus(status)
    if clean_name is None and field_status is _VERIFIED:
        # A verified name cannot be blank; downgrade rather than lie.
        field_status = _MISSING
    return {
        "nation_id": nation_id,
        "name": clean_name,
        "label": label,
        "status": field_status.value,
        "note": note,
    }


def ability_ref(
    ca: int | None,
    pa: int | None,
    status: str | FieldStatus = _UNCONFIRMED,
) -> dict[str, Any]:
    field_status = status if isinstance(status, FieldStatus) else FieldStatus(status)
    if ca is None and pa is None:
        field_status = _MISSING
    return {"ca": ca, "pa": pa, "status": field_status.value}


def combined_ability_status(
    ca: int | None,
    pa: int | None,
    ability_quality: QualityMap | None,
) -> str:
    """One search-row badge for CA/PA.

    ``verified`` only when both values are present and both fields are verified;
    a missing pair is ``missing``; everything else stays ``unconfirmed``.
    """
    if ca is None and pa is None:
        return _MISSING.value
    if ability_quality is None:
        return _UNCONFIRMED.value
    ca_status = ability_quality.get("ability.current", (_UNCONFIRMED.value, None))[0]
    pa_status = ability_quality.get("ability.potential", (_UNCONFIRMED.value, None))[0]
    if ca_status == _VERIFIED.value and pa_status == _VERIFIED.value:
        return _VERIFIED.value
    return _UNCONFIRMED.value


def position_view(
    primary: str | None, group: str | None
) -> dict[str, Any]:
    return {"primary": primary, "group": group}


def list_item(
    row: dict[str, Any],
    nation_quality: QualityMap,
    ability_quality: QualityMap | None = None,
) -> dict[str, Any]:
    """One ``player.search`` table row (no attributes)."""
    nation_id = row.get("nation_id")
    quality_status, note = nation_quality.get(
        str(nation_id), nation_quality.get("*", (_MISSING.value, None))
    )
    return {
        "player_uid": row["player_uid"],
        "name": row.get("name"),
        "age": row.get("age"),
        "nation": nation_view(nation_id, row.get("nation_name"), quality_status, note),
        "club": {"club_uid": row.get("club_uid"), "name": row.get("club_name")},
        "position": position_view(row.get("primary_position"), row.get("position_group")),
        "ability": ability_ref(
            row.get("ca"),
            row.get("pa"),
            combined_ability_status(row.get("ca"), row.get("pa"), ability_quality),
        ),
        "quality_status": row.get("quality_status", _UNCONFIRMED.value),
    }


def _field_value(
    key: str,
    value: Any,
    quality: QualityMap,
    *,
    default: FieldStatus,
) -> dict[str, Any]:
    status: FieldStatus
    note: str | None = None
    if key in quality:
        raw_status, note = quality[key]
        status = FieldStatus(raw_status)
    else:
        status = default
    if key in NOT_APPLICABLE_FIELDS:
        status = _NOT_APPLICABLE
        note = NOT_APPLICABLE_FIELDS[key]
    elif value is None and status is not _NOT_APPLICABLE:
        status = _MISSING
    return {"value": value, "status": status.value, "note": note}


def apply_provenance(
    entry: dict[str, Any], field_key: str, provenance: dict[str, dict[str, Any]] | None
) -> dict[str, Any]:
    """Attach verification provenance to a verified field entry.

    Only ``verified`` entries carry a source; missing / unconfirmed / N/A keep
    their four-state semantics and never gain a source label.
    """
    if not provenance or entry.get("status") != _VERIFIED.value:
        return entry
    info = provenance.get(field_key)
    if not info:
        return entry
    source = info.get("verification_source")
    if not source:
        return entry
    entry["verification_source"] = source
    entry["verification_label"] = source_label(str(source))
    entry["evidence_ref"] = info.get("evidence_ref")
    entry["inherited_from_build"] = info.get("inherited_from_build")
    return entry


def attribute_quality(
    attributes: dict[str, Any],
    quality: QualityMap,
) -> tuple[dict[str, int | None], dict[str, str]]:
    """Return (values, status strings) for the 52 attributes."""
    values: dict[str, int | None] = {}
    statuses: dict[str, str] = {}
    for name in ATTRIBUTE_NAMES:
        entry = _field_value(
            f"attributes.{name}", attributes.get(name), quality, default=_VERIFIED
        )
        values[name] = entry["value"]
        statuses[name] = entry["status"]
    return values, statuses


def build_detail(
    snapshot: dict[str, Any],
    *,
    import_id: str,
    aggregate_quality: QualityMap,
    player_quality: QualityMap,
    nation_quality: QualityMap,
    provenance: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Build a ``player.get`` payload with an explicit status per field."""
    quality: QualityMap = {**aggregate_quality, **player_quality}
    attributes = flatten_attribute_mapping(snapshot.get("attributes_json"))
    positions = snapshot.get("positions_json") or {}
    contract_json = snapshot.get("contract_json")

    attribute_fields: dict[str, dict[str, Any]] = {}
    for name in ATTRIBUTE_NAMES:
        attribute_fields[name] = _field_value(
            f"attributes.{name}", attributes.get(name), quality, default=_VERIFIED
        )
        apply_provenance(attribute_fields[name], f"player.attributes.{name}", provenance)
    attribute_values, attribute_statuses = attribute_quality(attributes, quality)
    position_scores = score_positions(attribute_values, attribute_statuses)

    ability_fields = {
        "current": _field_value(
            "ability.current", snapshot.get("ca"), quality, default=_UNCONFIRMED
        ),
        "potential": _field_value(
            "ability.potential", snapshot.get("pa"), quality, default=_UNCONFIRMED
        ),
        "potential_range_code": _field_value(
            "ability.potential_range_code", None, quality, default=_NOT_APPLICABLE
        ),
    }
    for name in ("current", "potential", "potential_range_code"):
        apply_provenance(ability_fields[name], f"player.ability.{name}", provenance)

    position_fields: dict[str, dict[str, Any]] = {
        "primary_position": _field_value(
            "positions", positions.get("primary_position"), quality, default=_VERIFIED
        ),
        "group": _field_value(
            "positions", positions.get("group"), quality, default=_VERIFIED
        ),
        "natural": _field_value(
            "positions", positions.get("natural"), quality, default=_VERIFIED
        ),
        "accomplished": _field_value(
            "positions", positions.get("accomplished"), quality, default=_VERIFIED
        ),
    }
    ratings = positions.get("ratings") or {}
    for code in POSITION_CODES:
        position_fields[f"rating.{code}"] = _field_value(
            "positions", ratings.get(code), quality, default=_VERIFIED
        )
    for entry in position_fields.values():
        apply_provenance(entry, "player.positions", provenance)

    contract_fields: dict[str, dict[str, Any]] | None = None
    if contract_json:
        value_state = contract_json.get("value_state")
        contract_fields = {}
        for key, quality_key in (
            ("wage", "contract.wage"),
            ("value", "contract.value"),
            ("start", "contract.start"),
            ("expiry", "contract.end"),
            ("squad_status", "contract.squad_status"),
            ("kind", "contract.kind"),
            ("on_loan", "contract.on_loan"),
        ):
            entry = _field_value(
                quality_key, contract_json.get(key), quality, default=_UNCONFIRMED
            )
            if key == "value" and isinstance(value_state, str):
                entry["value_state"] = value_state
                if entry["value"] is None and value_state in VALUE_STATE_NOTES:
                    # A sentinel state (not for sale / zero / not yet valued) is
                    # published data, not a missing value or a real number.
                    raw_status = quality.get(
                        quality_key, (_UNCONFIRMED.value, None)
                    )[0]
                    if raw_status == _MISSING.value:
                        raw_status = _UNCONFIRMED.value
                    entry["status"] = raw_status
                    entry["note"] = VALUE_STATE_NOTES[value_state]
            apply_provenance(entry, f"player.{quality_key}", provenance)
            contract_fields[key] = entry

    contract_status = _NOT_APPLICABLE
    if contract_fields:
        statuses = {
            entry["status"]
            for entry in contract_fields.values()
            if entry["status"] != _NOT_APPLICABLE.value
        }
        if not statuses:
            contract_status = _NOT_APPLICABLE
        elif _MISSING.value in statuses:
            contract_status = _MISSING
        elif _UNCONFIRMED.value in statuses:
            contract_status = _UNCONFIRMED
        else:
            contract_status = _VERIFIED

    identity_fields = {
        key: apply_provenance(
            _field_value(key, value, quality, default=_UNCONFIRMED),
            f"player.{key}",
            provenance,
        )
        for key, value in (
            ("age", snapshot.get("age")),
            ("unique_id", snapshot.get("unique_id")),
            ("club_name", snapshot.get("club_name")),
        )
    }
    identity_statuses = {key: entry["status"] for key, entry in identity_fields.items()}

    all_fields: dict[str, dict[str, Any]] = {
        **{f"attributes.{k}": v for k, v in attribute_fields.items()},
        **{f"ability.{k}": v for k, v in ability_fields.items()},
        **{f"positions.{k}": v for k, v in position_fields.items()},
        **(
            {f"contract.{k}": v for k, v in contract_fields.items()}
            if contract_fields
            else {}
        ),
    }
    missing = [key for key, entry in all_fields.items() if entry["status"] == _MISSING.value]
    unverified = [
        key
        for key, entry in all_fields.items()
        if entry["status"] == _UNCONFIRMED.value
    ]
    counts = {status.value: 0 for status in FieldStatus}
    for entry in all_fields.values():
        counts[entry["status"]] += 1

    nation_id = snapshot.get("nation_id")
    nation_status, nation_note = quality_nation(
        snapshot.get("nation_name"), nation_quality, nation_id
    )
    return {
        "player_uid": snapshot["player_uid"],
        "unique_id": snapshot.get("unique_id"),
        "import_id": import_id,
        "name": snapshot.get("name"),
        "age": snapshot.get("age"),
        "nation": nation_view(
            nation_id, snapshot.get("nation_name"), nation_status, nation_note
        ),
        "club": {
            "club_uid": snapshot.get("club_uid"),
            "name": snapshot.get("club_name"),
        },
        "positions": position_fields,
        "attributes": attribute_fields,
        "position_scores": position_scores,
        "ability": ability_fields,
        "contract": contract_fields,
        "contract_status": contract_status.value,
        "data_quality": {
            "snapshot_status": snapshot.get("quality_status"),
            "counts": counts,
            "nation_name_status": nation_status.value,
            "field_statuses": identity_statuses,
            "identity_fields": identity_fields,
        },
        "missing_fields": missing,
        "unverified_fields": unverified,
    }


def quality_nation(
    name: str | None, quality: QualityMap, nation_id: int | None
) -> tuple[FieldStatus, str | None]:
    key = str(nation_id) if nation_id is not None else "*"
    if key in quality:
        status, note = quality[key]
        return FieldStatus(status), note
    if "*" in quality:
        status, note = quality["*"]
        return FieldStatus(status), note
    return (_VERIFIED if name else _MISSING), None


__all__ = [
    "ability_ref",
    "attribute_quality",
    "build_detail",
    "combined_ability_status",
    "list_item",
    "nation_view",
    "position_view",
    "quality_nation",
]
