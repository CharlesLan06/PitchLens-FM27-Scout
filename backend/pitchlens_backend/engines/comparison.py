"""Player-to-player comparison engine.

The engine is deliberately transport-agnostic: it takes normalized player
inputs and returns plain, JSON-serializable data.  RPC handlers must not
re-implement any of this logic.

Output contract (stable keys)
-----------------------------
``players``            one head per input, in request order
``baseline_uid``       the first requested player
``metrics``            all 52 attributes, canonical order, with statuses,
                       spreads, leaders and deltas against the baseline
``ability``            CA/PA per player with field-level status (verified only
                       when the build passed manual in-game validation)
``weighting``          equal | custom | role_profile, with normalized weights
``scores``             weighted score, coverage and top contributions per player
``missing_fields``     metric -> uids without a value
``unverified_fields``  metric -> uids whose value is not field-level verified
``warnings``           human-readable caveats (never silently dropped)
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field

from ..schemas.enums import FieldStatus
from ..schemas.player import ATTRIBUTE_GROUPS, ATTRIBUTE_NAMES
from .role_scoring import (
    RoleScore,
    equal_weights,
    normalise_weights,
    resolve_weights,
    score_attributes,
)

ATTRIBUTE_GROUP_OF: dict[str, str] = {
    name: group for group, names in ATTRIBUTE_GROUPS.items() for name in names
}

MIN_PLAYERS = 2
MAX_PLAYERS = 6
LOW_COVERAGE_THRESHOLD = 0.8


@dataclass(frozen=True)
class PlayerComparisonInput:
    """One player, already normalized by the repository layer."""

    player_uid: int
    name: str | None = None
    age: int | None = None
    nation_label: str | None = None
    club_name: str | None = None
    primary_position: str | None = None
    attributes: Mapping[str, int | None] = field(default_factory=dict)
    attribute_status: Mapping[str, str] = field(default_factory=dict)
    ca: int | None = None
    pa: int | None = None
    ca_status: str = FieldStatus.UNCONFIRMED.value
    pa_status: str = FieldStatus.UNCONFIRMED.value
    snapshot_quality: str = FieldStatus.UNCONFIRMED.value


def _status_for(value: int | None, status: str | None) -> str:
    if value is None:
        return FieldStatus.MISSING.value
    if status is None:
        # No field-level evidence was supplied: never claim verified.
        return FieldStatus.UNCONFIRMED.value
    try:
        return FieldStatus(status).value
    except ValueError as exc:  # pragma: no cover - guarded by schema tests
        raise ValueError(f"invalid field status: {status!r}") from exc


def _int_or_none(value: object, label: str) -> int | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"{label} must be an integer or null")
    if not 0 <= value <= 20:
        raise ValueError(f"{label} must be between 0 and 20")
    return value


def _validate(players: Iterable[PlayerComparisonInput]) -> list[PlayerComparisonInput]:
    items = list(players)
    if not MIN_PLAYERS <= len(items) <= MAX_PLAYERS:
        raise ValueError(
            f"comparison requires between {MIN_PLAYERS} and {MAX_PLAYERS} players, "
            f"got {len(items)}"
        )
    uids = [item.player_uid for item in items]
    if len(set(uids)) != len(uids):
        raise ValueError("comparison players must be unique")
    for item in items:
        for name in ATTRIBUTE_NAMES:
            _int_or_none(item.attributes.get(name), f"{name} for player {item.player_uid}")
    return items


def _build_metric(
    key: str,
    label: str,
    group: str,
    values: dict[str, int | None],
    statuses: dict[str, str],
    baseline_uid: int,
) -> dict[str, object]:
    present = {uid: value for uid, value in values.items() if value is not None}
    spread = (max(present.values()) - min(present.values())) if present else None
    leaders: list[int] = []
    lows: list[int] = []
    if present:
        top = max(present.values())
        low = min(present.values())
        leaders = sorted(int(uid) for uid, value in present.items() if value == top)
        lows = sorted(int(uid) for uid, value in present.items() if value == low)
    baseline_value = values.get(str(baseline_uid))
    deltas = {
        uid: (
            value - baseline_value
            if value is not None and baseline_value is not None
            else None
        )
        for uid, value in values.items()
    }
    return {
        "key": key,
        "label": label,
        "group": group,
        "unit": "attribute_0_20",
        "values": values,
        "statuses": statuses,
        "baseline_deltas": deltas,
        "spread": spread,
        "leader_uids": leaders,
        "low_uids": lows,
    }


def _label(attribute: str) -> str:
    return attribute.replace("_", " ").title()


def compare(
    players: Iterable[PlayerComparisonInput],
    *,
    weights: Mapping[str, float] | None = None,
    role_profile: str | None = None,
    include_ability: bool = True,
) -> dict[str, object]:
    """Compare 2-6 players and return the serializable comparison payload."""
    items = _validate(players)
    uids = [item.player_uid for item in items]
    uid_keys = [str(uid) for uid in uids]
    baseline_uid = uids[0]

    weighted, source, profile_code = resolve_weights(
        role_profile=role_profile, weights=weights
    )
    if source == "equal":
        weighted = equal_weights()
    else:
        weighted = normalise_weights(weighted)

    heads = [
        {
            "player_uid": item.player_uid,
            "name": item.name,
            "age": item.age,
            "nation_label": item.nation_label,
            "club_name": item.club_name,
            "primary_position": item.primary_position,
        }
        for item in items
    ]

    metrics: list[dict[str, object]] = []
    missing_fields: dict[str, list[str]] = {}
    unverified_fields: dict[str, list[str]] = {}

    for attribute in ATTRIBUTE_NAMES:
        values: dict[str, int | None] = {}
        statuses: dict[str, str] = {}
        for item, uid_key in zip(items, uid_keys, strict=True):
            value = item.attributes.get(attribute)
            values[uid_key] = value
            statuses[uid_key] = _status_for(value, item.attribute_status.get(attribute))
            if value is None:
                missing_fields.setdefault(attribute, []).append(uid_key)
            elif statuses[uid_key] != FieldStatus.VERIFIED.value:
                unverified_fields.setdefault(attribute, []).append(uid_key)
        metrics.append(
            _build_metric(
                attribute,
                _label(attribute),
                ATTRIBUTE_GROUP_OF[attribute],
                values,
                statuses,
                baseline_uid,
            )
        )

    ability: dict[str, object] = {}
    if include_ability:
        for item, uid_key in zip(items, uid_keys, strict=True):
            ability[uid_key] = {
                "ca": {
                    "value": item.ca,
                    "status": _status_for(item.ca, item.ca_status),
                    "note": (
                        "manual in-game validation for this build; see "
                        "docs/ca_pa_validation.md"
                        if item.ca_status == FieldStatus.VERIFIED.value
                        else "CA is not field-level verified for this build"
                    ),
                },
                "pa": {
                    "value": item.pa,
                    "status": _status_for(item.pa, item.pa_status),
                    "note": (
                        "manual in-game validation for this build; see "
                        "docs/ca_pa_validation.md"
                        if item.pa_status == FieldStatus.VERIFIED.value
                        else "PA is not field-level verified for this build"
                    ),
                },
                "snapshot_quality": item.snapshot_quality,
            }

    scores: dict[str, object] = {}
    warnings: list[str] = []
    for item, uid_key in zip(items, uid_keys, strict=True):
        result: RoleScore = score_attributes(item.attributes, weighted)
        scores[uid_key] = result.as_dict()
        if result.coverage < LOW_COVERAGE_THRESHOLD:
            warnings.append(
                f"player {item.player_uid}: attribute coverage is "
                f"{result.coverage:.0%} for this weighting"
            )
    if ability and any(
        row["ca"]["status"] != FieldStatus.VERIFIED.value  # type: ignore[index]
        or row["pa"]["status"] != FieldStatus.VERIFIED.value  # type: ignore[index]
        for row in ability.values()
    ):
        warnings.append("CA/PA are not fully field-level verified for this build")
    if missing_fields:
        warnings.append(
            f"{len(missing_fields)} attribute(s) have missing values; "
            "see missing_fields"
        )
    if unverified_fields:
        warnings.append(
            f"{len(unverified_fields)} attribute(s) are not field-level verified; "
            "see unverified_fields"
        )

    return {
        "players": heads,
        "baseline_uid": baseline_uid,
        "metrics": metrics,
        "ability": ability,
        "weighting": {
            "source": source,
            "profile_code": profile_code,
            "weights": {key: round(value, 8) for key, value in weighted.items()},
        },
        "scores": scores,
        "missing_fields": missing_fields,
        "unverified_fields": unverified_fields,
        "warnings": warnings,
    }


__all__ = [
    "ATTRIBUTE_GROUP_OF",
    "MAX_PLAYERS",
    "MIN_PLAYERS",
    "PlayerComparisonInput",
    "compare",
]
