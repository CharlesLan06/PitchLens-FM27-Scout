"""Configurable role profiles and attribute scoring.

The scoring maths deliberately lives here, not in an RPC handler, so the same
code can back ``role.score``, ``player.compare`` and future UI features.

Honesty rules
-------------
* A score is only comparable between players when ``coverage`` is comparable:
  ``coverage`` is the share of the profile's weight that the player actually
  has values for.  A player with half the profile missing gets a low coverage
  flag instead of a silently renormalised "great" score.
* The profiles are PitchLens-original editorial weights.  They are *not*
  derived from Sports Interactive's engine or from any licensed data set.
"""

from __future__ import annotations

import math
from collections.abc import Mapping
from dataclasses import dataclass, field
from types import MappingProxyType

from ..schemas.player import ATTRIBUTE_NAMES

WEIGHT_EPSILON = 1e-9


@dataclass(frozen=True)
class RoleProfileDefinition:
    code: str
    name: str
    description: str
    weights: Mapping[str, float]
    source: str = "PitchLens original"
    license: str = "project-owned editorial weights"

    def normalised_weights(self) -> dict[str, float]:
        return normalise_weights(self.weights)


def _profile(
    code: str, name: str, description: str, weights: Mapping[str, float]
) -> RoleProfileDefinition:
    return RoleProfileDefinition(
        code=code,
        name=name,
        description=description,
        weights=MappingProxyType(dict(weights)),
    )


BUILTIN_ROLE_PROFILES: tuple[RoleProfileDefinition, ...] = (
    _profile(
        "goalkeeper",
        "Goalkeeper",
        "Shot-stopping first, with distribution and area command as secondary traits.",
        {
            "handling": 0.20,
            "reflexes": 0.20,
            "one_on_ones": 0.12,
            "aerial_reach": 0.12,
            "command_of_area": 0.10,
            "communication": 0.06,
            "kicking": 0.06,
            "rushing_out": 0.05,
            "throwing": 0.04,
            "punching": 0.03,
            "eccentricity": 0.02,
        },
    ),
    _profile(
        "centre_back",
        "Centre Back",
        "Defensive duel winner who holds position and wins aerial balls.",
        {
            "marking": 0.16,
            "tackling": 0.16,
            "heading": 0.12,
            "positioning": 0.12,
            "concentration": 0.10,
            "strength": 0.10,
            "jumping_reach": 0.10,
            "anticipation": 0.06,
            "composure": 0.04,
            "bravery": 0.04,
        },
    ),
    _profile(
        "full_back",
        "Full Back",
        "Two-way wide defender: recovery pace plus crossing and stamina.",
        {
            "crossing": 0.14,
            "tackling": 0.12,
            "marking": 0.10,
            "positioning": 0.09,
            "stamina": 0.10,
            "pace": 0.10,
            "acceleration": 0.09,
            "work_rate": 0.08,
            "teamwork": 0.06,
            "anticipation": 0.05,
            "composure": 0.04,
            "dribbling": 0.03,
        },
    ),
    _profile(
        "defensive_midfielder",
        "Defensive Midfielder",
        "Screening passer who protects the back line and recycles possession.",
        {
            "tackling": 0.16,
            "marking": 0.12,
            "positioning": 0.13,
            "concentration": 0.10,
            "anticipation": 0.10,
            "passing": 0.10,
            "stamina": 0.08,
            "teamwork": 0.07,
            "strength": 0.06,
            "composure": 0.05,
            "work_rate": 0.03,
        },
    ),
    _profile(
        "central_midfielder",
        "Central Midfielder",
        "Box-to-box passer who links defence and attack.",
        {
            "passing": 0.16,
            "technique": 0.10,
            "vision": 0.10,
            "first_touch": 0.10,
            "decisions": 0.09,
            "stamina": 0.09,
            "teamwork": 0.08,
            "work_rate": 0.07,
            "anticipation": 0.07,
            "composure": 0.06,
            "long_shots": 0.04,
            "tackling": 0.04,
        },
    ),
    _profile(
        "playmaker",
        "Playmaker",
        "Final-third creator: vision, passing quality and improvisation.",
        {
            "vision": 0.18,
            "passing": 0.16,
            "technique": 0.11,
            "first_touch": 0.10,
            "decisions": 0.10,
            "flair": 0.08,
            "composure": 0.07,
            "long_shots": 0.05,
            "off_the_ball": 0.05,
            "dribbling": 0.04,
            "anticipation": 0.04,
            "free_kick_taking": 0.02,
        },
    ),
    _profile(
        "winger",
        "Winger",
        "Wide one-v-one threat with delivery and recovery pace.",
        {
            "dribbling": 0.16,
            "crossing": 0.14,
            "pace": 0.12,
            "acceleration": 0.12,
            "technique": 0.10,
            "off_the_ball": 0.09,
            "first_touch": 0.07,
            "agility": 0.06,
            "flair": 0.05,
            "balance": 0.04,
            "stamina": 0.03,
            "finishing": 0.02,
        },
    ),
    _profile(
        "striker",
        "Striker",
        "Penalty-box finisher: movement, finishing and aerial presence.",
        {
            "finishing": 0.20,
            "off_the_ball": 0.14,
            "composure": 0.10,
            "heading": 0.10,
            "anticipation": 0.09,
            "first_touch": 0.07,
            "pace": 0.07,
            "technique": 0.06,
            "acceleration": 0.06,
            "strength": 0.05,
            "dribbling": 0.03,
            "balance": 0.03,
        },
    ),
)

ROLE_PROFILE_BY_CODE: dict[str, RoleProfileDefinition] = {
    profile.code: profile for profile in BUILTIN_ROLE_PROFILES
}


def normalise_weights(weights: Mapping[str, float]) -> dict[str, float]:
    """Validate attribute weights and renormalise them to sum to 1.0."""
    if not weights:
        raise ValueError("at least one attribute weight is required")
    clean: dict[str, float] = {}
    for key, raw in weights.items():
        if key not in ATTRIBUTE_NAMES:
            raise ValueError(f"unknown attribute: {key!r}")
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise ValueError(f"weight for {key!r} must be a number")
        number = float(raw)
        if not math.isfinite(number) or number < 0:
            raise ValueError(f"weight for {key!r} must be a finite non-negative number")
        if number > 0:
            clean[key] = number
    total = sum(clean.values())
    if total <= WEIGHT_EPSILON:
        raise ValueError("at least one positive attribute weight is required")
    return {key: value / total for key, value in clean.items()}


@dataclass(frozen=True)
class RoleScore:
    """Serializable result of scoring one attribute block."""

    score_0_20: float | None
    score_0_100: float | None
    coverage: float
    contributions: list[dict[str, object]] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, object]:
        return {
            "score_0_20": self.score_0_20,
            "score_0_100": self.score_0_100,
            "coverage": self.coverage,
            "contributions": list(self.contributions),
            "missing": list(self.missing),
        }


def score_attributes(
    attributes: Mapping[str, int | None],
    weights: Mapping[str, float],
) -> RoleScore:
    """Score ``attributes`` against normalised ``weights``.

    ``coverage`` is the fraction of the total weight with a present value.  When
    nothing is present the score is ``None`` rather than a misleading zero.
    """
    normalised = normalise_weights(weights)
    available_weight = 0.0
    weighted_sum = 0.0
    contributions: list[dict[str, object]] = []
    missing: list[str] = []
    for attribute, weight in normalised.items():
        value = attributes.get(attribute)
        if value is None:
            missing.append(attribute)
            continue
        if isinstance(value, bool) or not isinstance(value, int):
            raise ValueError(f"attribute {attribute!r} must be an integer or null")
        available_weight += weight
        points = weight * value
        weighted_sum += points
        contributions.append(
            {
                "attribute": attribute,
                "weight": round(weight, 6),
                "value": value,
                "points": round(points, 4),
            }
        )
    contributions.sort(key=lambda item: (-float(item["points"]), str(item["attribute"])))
    if available_weight <= WEIGHT_EPSILON:
        return RoleScore(
            score_0_20=None,
            score_0_100=None,
            coverage=0.0,
            contributions=[],
            missing=missing,
        )
    score_0_20 = weighted_sum / available_weight
    return RoleScore(
        score_0_20=round(score_0_20, 3),
        score_0_100=round(score_0_20 * 5, 1),
        coverage=round(available_weight, 4),
        contributions=contributions,
        missing=missing,
    )


def resolve_weights(
    *, role_profile: str | None, weights: Mapping[str, float] | None
) -> tuple[dict[str, float], str, str | None]:
    """Return ``(weights, source, profile_code)`` for a compare request."""
    if role_profile is not None and weights is not None:
        raise ValueError("weights and role_profile are mutually exclusive")
    if role_profile is not None:
        profile = ROLE_PROFILE_BY_CODE.get(role_profile)
        if profile is None:
            known = ", ".join(sorted(ROLE_PROFILE_BY_CODE))
            raise ValueError(f"unknown role profile {role_profile!r} (known: {known})")
        return profile.normalised_weights(), "role_profile", profile.code
    if weights is not None:
        return normalise_weights(weights), "custom", None
    return {}, "equal", None


def equal_weights() -> dict[str, float]:
    weight = 1.0 / len(ATTRIBUTE_NAMES)
    return {name: weight for name in ATTRIBUTE_NAMES}


__all__ = [
    "BUILTIN_ROLE_PROFILES",
    "ROLE_PROFILE_BY_CODE",
    "RoleProfileDefinition",
    "RoleScore",
    "equal_weights",
    "normalise_weights",
    "resolve_weights",
    "score_attributes",
]
