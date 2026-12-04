"""Role-scoring engine (original PitchLens editorial weights)."""

from .role_scoring import (
    BUILTIN_ROLE_PROFILES,
    ROLE_PROFILE_BY_CODE,
    RoleProfileDefinition,
    RoleScore,
    equal_weights,
    normalise_weights,
    resolve_weights,
    score_attributes,
)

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
