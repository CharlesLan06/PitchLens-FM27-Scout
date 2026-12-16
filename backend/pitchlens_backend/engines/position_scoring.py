"""PitchLens position-fit scores (editorial, not official game ratings).

Unlike :mod:`role_scoring`, which may compare a partial profile after
renormalising the available weights, a position score is only published when
every required attribute is present.  A missing or not-applicable input
therefore returns ``score = None``; an unconfirmed input keeps the number but
marks the whole score as unconfirmed.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from types import MappingProxyType

from ..schemas.enums import FieldStatus
from ..schemas.player import ATTRIBUTE_NAMES, POSITION_CODES
from .role_scoring import normalise_weights

POSITION_SCORE_SOURCE = "PitchLens original editorial position weights (not an official game rating)"
POSITION_SCORE_BASIS = (
    "Weighted mean of the profile's required attributes on the 0–20 attribute scale. "
    "Any missing required input blocks the score; unconfirmed inputs keep it provisional."
)


@dataclass(frozen=True)
class PositionWeightProfile:
    code: str
    name: str
    description: str
    weights: Mapping[str, float]

    def normalised_weights(self) -> dict[str, float]:
        return normalise_weights(self.weights)


def _profile(
    code: str, name: str, description: str, weights: Mapping[str, float]
) -> PositionWeightProfile:
    return PositionWeightProfile(
        code=code,
        name=name,
        description=description,
        weights=MappingProxyType(dict(weights)),
    )


# The weights are project-owned editorial judgements.  Left/right variants use
# mirrored weights because the current attribute contract is foot-agnostic.
BUILTIN_POSITION_PROFILES: tuple[PositionWeightProfile, ...] = (
    _profile(
        "GK",
        "Goalkeeper",
        "Handling, reflexes and aerial command.",
        {
            "handling": 0.20, "reflexes": 0.20, "one_on_ones": 0.12,
            "aerial_reach": 0.12, "command_of_area": 0.10, "communication": 0.06,
            "kicking": 0.06, "rushing_out": 0.05, "throwing": 0.04,
            "punching": 0.03, "eccentricity": 0.02,
        },
    ),
    _profile(
        "SW",
        "Sweeper",
        "Reading danger, covering space and starting moves.",
        {
            "anticipation": 0.14, "positioning": 0.13, "decisions": 0.12,
            "passing": 0.12, "concentration": 0.10, "composure": 0.09,
            "tackling": 0.08, "marking": 0.06, "heading": 0.05,
            "strength": 0.04, "pace": 0.04, "vision": 0.03,
        },
    ),
    _profile(
        "DL",
        "Left Back",
        "Wide defending, recovery running and delivery.",
        {
            "crossing": 0.13, "tackling": 0.13, "marking": 0.10,
            "positioning": 0.09, "stamina": 0.10, "pace": 0.09,
            "acceleration": 0.08, "work_rate": 0.07, "teamwork": 0.05,
            "anticipation": 0.05, "composure": 0.04, "dribbling": 0.04,
            "strength": 0.03,
        },
    ),
    _profile(
        "DC",
        "Centre Back",
        "Duel defending, positioning and aerial strength.",
        {
            "marking": 0.16, "tackling": 0.16, "heading": 0.12,
            "positioning": 0.11, "concentration": 0.09, "strength": 0.10,
            "jumping_reach": 0.09, "anticipation": 0.06, "composure": 0.04,
            "bravery": 0.04, "decisions": 0.03,
        },
    ),
    _profile(
        "DR",
        "Right Back",
        "Wide defending, recovery running and delivery.",
        {
            "crossing": 0.13, "tackling": 0.13, "marking": 0.10,
            "positioning": 0.09, "stamina": 0.10, "pace": 0.09,
            "acceleration": 0.08, "work_rate": 0.07, "teamwork": 0.05,
            "anticipation": 0.05, "composure": 0.04, "dribbling": 0.04,
            "strength": 0.03,
        },
    ),
    _profile(
        "DM",
        "Defensive Midfielder",
        "Screening, anticipation and recycling possession.",
        {
            "tackling": 0.16, "marking": 0.12, "positioning": 0.13,
            "concentration": 0.10, "anticipation": 0.10, "passing": 0.10,
            "stamina": 0.08, "teamwork": 0.07, "strength": 0.06,
            "composure": 0.05, "work_rate": 0.03,
        },
    ),
    _profile(
        "ML",
        "Left Midfielder",
        "Wide running, carrying and delivery from midfield.",
        {
            "crossing": 0.16, "dribbling": 0.14, "pace": 0.11,
            "acceleration": 0.10, "technique": 0.08, "off_the_ball": 0.08,
            "first_touch": 0.06, "work_rate": 0.07, "stamina": 0.07,
            "teamwork": 0.05, "agility": 0.04, "balance": 0.02,
            "marking": 0.02,
        },
    ),
    _profile(
        "MC",
        "Central Midfielder",
        "Passing, vision and box-to-box work.",
        {
            "passing": 0.16, "technique": 0.10, "vision": 0.10,
            "first_touch": 0.10, "decisions": 0.09, "stamina": 0.09,
            "teamwork": 0.08, "work_rate": 0.07, "anticipation": 0.07,
            "composure": 0.06, "long_shots": 0.04, "tackling": 0.04,
        },
    ),
    _profile(
        "MR",
        "Right Midfielder",
        "Wide running, carrying and delivery from midfield.",
        {
            "crossing": 0.16, "dribbling": 0.14, "pace": 0.11,
            "acceleration": 0.10, "technique": 0.08, "off_the_ball": 0.08,
            "first_touch": 0.06, "work_rate": 0.07, "stamina": 0.07,
            "teamwork": 0.05, "agility": 0.04, "balance": 0.02,
            "marking": 0.02,
        },
    ),
    _profile(
        "AML",
        "Attacking Left Midfielder",
        "One-v-one carrying, invention and finishing from the left.",
        {
            "dribbling": 0.15, "crossing": 0.12, "pace": 0.11,
            "acceleration": 0.10, "technique": 0.10, "off_the_ball": 0.09,
            "finishing": 0.08, "first_touch": 0.07, "flair": 0.06,
            "vision": 0.04, "work_rate": 0.04, "agility": 0.04,
        },
    ),
    _profile(
        "AMC",
        "Attacking Midfielder",
        "Chance creation between the lines.",
        {
            "vision": 0.17, "passing": 0.16, "technique": 0.11,
            "first_touch": 0.10, "decisions": 0.10, "flair": 0.08,
            "composure": 0.07, "off_the_ball": 0.06, "dribbling": 0.05,
            "long_shots": 0.04, "anticipation": 0.04, "finishing": 0.02,
        },
    ),
    _profile(
        "AMR",
        "Attacking Right Midfielder",
        "One-v-one carrying, invention and finishing from the right.",
        {
            "dribbling": 0.15, "crossing": 0.12, "pace": 0.11,
            "acceleration": 0.10, "technique": 0.10, "off_the_ball": 0.09,
            "finishing": 0.08, "first_touch": 0.07, "flair": 0.06,
            "vision": 0.04, "work_rate": 0.04, "agility": 0.04,
        },
    ),
    _profile(
        "STC",
        "Striker",
        "Penalty-box finishing, movement and aerial presence.",
        {
            "finishing": 0.20, "off_the_ball": 0.14, "composure": 0.10,
            "heading": 0.10, "anticipation": 0.09, "first_touch": 0.07,
            "pace": 0.07, "technique": 0.06, "acceleration": 0.06,
            "strength": 0.05, "dribbling": 0.03, "balance": 0.03,
        },
    ),
    _profile(
        "WBL",
        "Wing Back (Left)",
        "High-volume wide defending and crossing.",
        {
            "crossing": 0.15, "tackling": 0.13, "marking": 0.09,
            "positioning": 0.07, "stamina": 0.13, "pace": 0.11,
            "acceleration": 0.09, "work_rate": 0.09, "teamwork": 0.05,
            "anticipation": 0.04, "dribbling": 0.03, "strength": 0.02,
        },
    ),
    _profile(
        "WBR",
        "Wing Back (Right)",
        "High-volume wide defending and crossing.",
        {
            "crossing": 0.15, "tackling": 0.13, "marking": 0.09,
            "positioning": 0.07, "stamina": 0.13, "pace": 0.11,
            "acceleration": 0.09, "work_rate": 0.09, "teamwork": 0.05,
            "anticipation": 0.04, "dribbling": 0.03, "strength": 0.02,
        },
    ),
)

POSITION_PROFILE_BY_CODE: dict[str, PositionWeightProfile] = {
    profile.code: profile for profile in BUILTIN_POSITION_PROFILES
}

assert tuple(POSITION_PROFILE_BY_CODE) == POSITION_CODES


def score_position(
    code: str,
    attributes: Mapping[str, int | None],
    statuses: Mapping[str, str | FieldStatus],
) -> dict[str, object]:
    """Score one player for one position; never substitutes a missing input."""
    profile = POSITION_PROFILE_BY_CODE.get(code)
    if profile is None:
        raise ValueError(f"unknown position code: {code!r}")
    weights = profile.normalised_weights()
    missing: list[str] = []
    unconfirmed: list[str] = []
    not_applicable: list[str] = []
    total = 0.0
    available_weight = 0.0
    for attribute in weights:
        value = attributes.get(attribute)
        raw_status = statuses.get(attribute)
        if raw_status is None:
            # A value without field-level evidence is provisional, never verified.
            status = FieldStatus.MISSING if value is None else FieldStatus.UNCONFIRMED
        else:
            status = FieldStatus(raw_status)
        if status is FieldStatus.NOT_APPLICABLE:
            not_applicable.append(attribute)
            missing.append(attribute)
            continue
        if value is None or status is FieldStatus.MISSING:
            missing.append(attribute)
            continue
        if isinstance(value, bool) or not isinstance(value, int):
            raise ValueError(f"attribute {attribute!r} must be an integer or null")
        if not 0 <= value <= 20:
            raise ValueError(f"attribute {attribute!r} must be between 0 and 20")
        if attribute not in ATTRIBUTE_NAMES:
            raise ValueError(f"unknown attribute: {attribute!r}")
        available_weight += weights[attribute]
        total += weights[attribute] * float(value)
        if status is FieldStatus.UNCONFIRMED:
            unconfirmed.append(attribute)

    coverage = round(available_weight, 6)
    if missing:
        return {
            "code": code,
            "name": profile.name,
            "description": profile.description,
            "score_0_20": None,
            "score_0_100": None,
            "coverage": coverage,
            "status": FieldStatus.MISSING.value,
            "missing": missing,
            "unconfirmed": unconfirmed,
            "not_applicable": not_applicable,
            "weights": {key: round(value, 6) for key, value in weights.items()},
            "source": POSITION_SCORE_SOURCE,
            "basis": POSITION_SCORE_BASIS,
        }

    status = FieldStatus.UNCONFIRMED if unconfirmed else FieldStatus.VERIFIED
    return {
        "code": code,
        "name": profile.name,
        "description": profile.description,
        "score_0_20": round(total, 3),
        "score_0_100": round(total * 5, 1),
        "coverage": coverage,
        "status": status.value,
        "missing": [],
        "unconfirmed": unconfirmed,
        "not_applicable": [],
        "weights": {key: round(value, 6) for key, value in weights.items()},
        "source": POSITION_SCORE_SOURCE,
        "basis": POSITION_SCORE_BASIS,
    }


def score_positions(
    attributes: Mapping[str, int | None],
    statuses: Mapping[str, str | FieldStatus],
) -> list[dict[str, object]]:
    """Return all 15 position scores in canonical position-code order."""
    return [score_position(code, attributes, statuses) for code in POSITION_CODES]


__all__ = [
    "BUILTIN_POSITION_PROFILES",
    "POSITION_PROFILE_BY_CODE",
    "POSITION_SCORE_BASIS",
    "POSITION_SCORE_SOURCE",
    "PositionWeightProfile",
    "score_position",
    "score_positions",
]
