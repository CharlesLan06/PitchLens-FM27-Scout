"""Repository-layer errors.

Transport code maps these to RPC error codes; repositories themselves know
nothing about JSON-RPC.
"""

from __future__ import annotations


class RepositoryError(Exception):
    """Base class for expected repository failures."""


class RecordNotFoundError(RepositoryError):
    def __init__(self, message: str, *, resource: str | None = None):
        super().__init__(message)
        self.resource = resource


class ConflictError(RepositoryError):
    """A uniqueness or state conflict (for example an existing file)."""
