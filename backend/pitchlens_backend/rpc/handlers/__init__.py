"""RPC handler registry.

Every public method is a plain function ``handler(app, params, *, progress,
cancel_check) -> dict``.  The server owns validation, framing and error mapping;
handlers own business rules and delegate to repositories/engines.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from pydantic import BaseModel

Handler = Callable[..., dict[str, Any]]
REGISTRY: dict[str, tuple[type[BaseModel], Handler]] = {}


def method(
    name: str, params_model: type[BaseModel]
) -> Callable[[Handler], Handler]:
    """Register ``name`` with its params schema."""

    def register(handler: Handler) -> Handler:
        if name in REGISTRY:  # pragma: no cover - programming error
            raise RuntimeError(f"duplicate RPC method registration: {name}")
        REGISTRY[name] = (params_model, handler)
        return handler

    return register


def get_method(name: str) -> tuple[type[BaseModel], Handler] | None:
    return REGISTRY.get(name)


def method_names() -> list[str]:
    return sorted(REGISTRY)


# Importing the modules fills the registry; keep this at the bottom.
from . import club, export, player, preset, role, save, shortlist  # noqa: E402,F401

__all__ = ["REGISTRY", "Handler", "get_method", "method", "method_names"]
