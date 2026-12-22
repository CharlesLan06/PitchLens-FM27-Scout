"""Editorial fit scores for the My Club tactics board.

Two clearly separated signals are produced per player:

* **Position fit** — the save's own position familiarity rating (0–20) when
  present, otherwise a transparent editorial position score.  The UI labels the
  source so a fallback is never mistaken for save data.
* **Role fit** — a weighted mean of the role's blended attribute profile on the
  0–20 attribute scale.  These weights are PitchLens editorial judgements built
  from the existing position and role profiles; they are not official FM role
  ratings.  Missing attributes reduce coverage and never count as zero.
"""

from __future__ import annotations

from collections.abc import Mapping
from functools import lru_cache

from ..schemas.enums import FieldStatus
from ..schemas.player import POSITION_CODES
from .position_scoring import (
    BUILTIN_POSITION_PROFILES,
    POSITION_PROFILE_BY_CODE,
    score_positions,
)
from .role_scoring import BUILTIN_ROLE_PROFILES, WEIGHT_EPSILON, normalise_weights
from .tactics_catalog import ROLES, RoleDef

_POSITION_WEIGHTS = {
    profile.code: profile.normalised_weights() for profile in BUILTIN_POSITION_PROFILES
}
_ROLE_WEIGHTS = {
    profile.code: profile.normalised_weights() for profile in BUILTIN_ROLE_PROFILES
}

POSITION_FIT_SOURCE_SAVE = "save_position_rating"
POSITION_FIT_SOURCE_EDITORIAL = "editorial_position_score"
ROLE_FIT_SOURCE = "PitchLens editorial role weights (not an official game rating)"


@lru_cache(maxsize=None)
def _weights_for_mix(
    mix: tuple[tuple[str, str, float], ...]
) -> tuple[tuple[str, float], ...]:
    combined: dict[str, float] = {}
    for kind, code, factor in mix:
        if factor <= 0:
            continue
        if kind == "pos":
            source = _POSITION_WEIGHTS.get(code)
        elif kind == "role":
            source = _ROLE_WEIGHTS.get(code)
        else:  # pragma: no cover - programming error in the catalogue
            raise ValueError(f"unknown fit profile kind: {kind!r}")
        if source is None:  # pragma: no cover - programming error
            raise ValueError(f"unknown fit profile: {kind}:{code}")
        for attribute, weight in source.items():
            combined[attribute] = combined.get(attribute, 0.0) + factor * weight
    normalised = normalise_weights(combined)
    return tuple(normalised.items())


def role_weights(role_key: str) -> dict[str, float]:
    role = next((item for item in ROLES if item.key == role_key), None)
    if role is None:
        raise ValueError(f"unknown role key: {role_key!r}")
    return _role_weights_for_role(role)


@lru_cache(maxsize=None)
def _role_weights_for_role(role: RoleDef) -> dict[str, float]:
    return dict(_weights_for_mix(role.fit_mix))


def _coerce_status(raw: object, value: int | None) -> FieldStatus:
    if raw is None:
        return FieldStatus.MISSING if value is None else FieldStatus.UNCONFIRMED
    return FieldStatus(raw)  # type: ignore[arg-type]


def score_role_fit(
    role: RoleDef,
    attributes: Mapping[str, int | None],
    statuses: Mapping[str, str | FieldStatus],
) -> dict[str, object]:
    weights = _role_weights_for_role(role)
    total = 0.0
    available_weight = 0.0
    missing: list[str] = []
    unconfirmed: list[str] = []
    for attribute, weight in weights.items():
        value = attributes.get(attribute)
        status = _coerce_status(statuses.get(attribute), value)
        if status is FieldStatus.NOT_APPLICABLE:
            missing.append(attribute)
            continue
        if value is None or status is FieldStatus.MISSING:
            missing.append(attribute)
            continue
        if isinstance(value, bool) or not isinstance(value, int):
            raise ValueError(f"attribute {attribute!r} must be an integer or null")
        if not 0 <= value <= 20:
            raise ValueError(f"attribute {attribute!r} must be between 0 and 20")
        available_weight += weight
        total += weight * float(value)
        if status is FieldStatus.UNCONFIRMED:
            unconfirmed.append(attribute)
    coverage = round(available_weight, 4)
    if available_weight <= WEIGHT_EPSILON:
        return {
            "score_0_20": None,
            "score_0_100": None,
            "coverage": 0.0,
            "status": FieldStatus.MISSING.value,
            "missing_count": len(missing),
            "unconfirmed_count": len(unconfirmed),
            "source": ROLE_FIT_SOURCE,
        }
    score = total / available_weight
    status = FieldStatus.UNCONFIRMED if unconfirmed else FieldStatus.VERIFIED
    return {
        "score_0_20": round(score, 2),
        "score_0_100": round(score * 5.0, 1),
        "coverage": coverage,
        "status": status.value,
        "missing_count": len(missing),
        "unconfirmed_count": len(unconfirmed),
        "source": ROLE_FIT_SOURCE,
    }


def score_all_roles(
    attributes: Mapping[str, int | None],
    statuses: Mapping[str, str | FieldStatus],
) -> dict[str, dict[str, object]]:
    return {
        role.key: score_role_fit(role, attributes, statuses) for role in ROLES
    }


def build_position_fit(
    raw_positions: object,
    attributes: Mapping[str, int | None],
    statuses: Mapping[str, str | FieldStatus],
) -> dict[str, dict[str, object]]:
    """Return fit entries keyed by upper-case position code (all 15 codes)."""
    ratings: Mapping[str, object] = {}
    raw_natural: list[str] = []
    raw_accomplished: list[str] = []
    if isinstance(raw_positions, Mapping):
        maybe_ratings = raw_positions.get("ratings")
        if isinstance(maybe_ratings, Mapping):
            ratings = maybe_ratings
        natural = raw_positions.get("natural")
        if isinstance(natural, list):
            raw_natural = [str(item).upper() for item in natural if item]
        accomplished = raw_positions.get("accomplished")
        if isinstance(accomplished, list):
            raw_accomplished = [str(item).upper() for item in accomplished if item]
    editorial_rows = score_positions(attributes, statuses)
    editorial = {str(row["code"]): row for row in editorial_rows}
    result: dict[str, dict[str, object]] = {}
    for code in POSITION_CODES:
        raw_value = ratings.get(code.lower(), ratings.get(code))
        raw_rating: int | None = None
        if (
            isinstance(raw_value, int)
            and not isinstance(raw_value, bool)
            and 1 <= raw_value <= 20
        ):
            raw_rating = raw_value
        fallback = editorial[code]
        if raw_rating is not None:
            result[code] = {
                "code": code,
                "score_0_20": float(raw_rating),
                "score_0_100": float(raw_rating * 5),
                "source": POSITION_FIT_SOURCE_SAVE,
                "status": FieldStatus.UNCONFIRMED.value,
                "raw_rating": raw_rating,
                "editorial_score_0_20": fallback["score_0_20"],
                "natural": code in raw_natural,
                "accomplished": code in raw_accomplished,
                "missing_count": 0,
            }
        elif fallback["score_0_20"] is not None:
            result[code] = {
                "code": code,
                "score_0_20": fallback["score_0_20"],
                "score_0_100": fallback["score_0_100"],
                "source": POSITION_FIT_SOURCE_EDITORIAL,
                "status": fallback["status"],
                "raw_rating": None,
                "editorial_score_0_20": fallback["score_0_20"],
                "natural": code in raw_natural,
                "accomplished": code in raw_accomplished,
                "missing_count": len(fallback["missing"]),
            }
        else:
            result[code] = {
                "code": code,
                "score_0_20": None,
                "score_0_100": None,
                "source": "missing",
                "status": FieldStatus.MISSING.value,
                "raw_rating": None,
                "editorial_score_0_20": None,
                "natural": code in raw_natural,
                "accomplished": code in raw_accomplished,
                "missing_count": len(fallback["missing"]),
            }
    return result


__all__ = [
    "POSITION_FIT_SOURCE_EDITORIAL",
    "POSITION_FIT_SOURCE_SAVE",
    "ROLE_FIT_SOURCE",
    "build_position_fit",
    "role_weights",
    "score_all_roles",
    "score_role_fit",
]
