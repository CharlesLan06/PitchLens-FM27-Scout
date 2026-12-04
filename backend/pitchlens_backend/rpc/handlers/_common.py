"""Shared helpers for RPC handlers."""

from __future__ import annotations

import time
from typing import Any

from ..context import ApplicationContext


def resolve_import_id(app: ApplicationContext, requested: str | None) -> str:
    """Resolve an optional ``import_id`` against the latest ready import."""
    record = app.saves.resolve(requested)
    return record.id


def elapsed_ms(started: float) -> float:
    return round((time.perf_counter() - started) * 1000.0, 3)


def dump(model: Any, *, model_type: type | None = None) -> dict[str, Any]:
    """Validate a payload against a schema and return JSON-ready data."""
    if model_type is None:
        return model.model_dump(mode="json")
    return model_type.model_validate(model).model_dump(mode="json")


__all__ = ["dump", "elapsed_ms", "resolve_import_id"]
