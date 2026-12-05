"""Comparison preset persistence (user data)."""

from __future__ import annotations

import threading
import uuid
from typing import Any

from sqlalchemy import select

from ..database.models import ComparisonPreset
from ..services.import_service import utc_now
from .base import Repository
from .errors import RecordNotFoundError


class ComparisonPresetRepository(Repository):
    def __init__(
        self, session_factory: Any, write_lock: threading.RLock | None = None
    ) -> None:
        super().__init__(session_factory, write_lock)

    def save(
        self,
        *,
        name: str,
        description: str | None,
        player_uids: list[int],
        weights: dict[str, float] | None,
        role_profile: str | None = None,
        save_import_id: str | None = None,
        preset_id: str | None = None,
    ) -> dict[str, Any]:
        now = utc_now()
        weights_json: dict[str, float] = dict(weights or {})
        with self.write() as session:
            if preset_id:
                row = session.get(ComparisonPreset, preset_id)
                if row is None:
                    raise RecordNotFoundError(
                        f"comparison preset not found: {preset_id}",
                        resource="comparison_preset",
                    )
                row.name = name.strip()
                row.description = description
                row.player_uids_json = list(player_uids)
                row.weights_json = weights_json
                row.role_profile = role_profile
                row.save_import_id = save_import_id
                row.updated_at = now
            else:
                row = ComparisonPreset(
                    id=str(uuid.uuid4()),
                    name=name.strip(),
                    description=description,
                    player_uids_json=list(player_uids),
                    weights_json=weights_json,
                    role_profile=role_profile,
                    save_import_id=save_import_id,
                    created_at=now,
                    updated_at=now,
                )
                session.add(row)
        return self.require(row.id)

    def list(self) -> list[dict[str, Any]]:
        with self.read() as session:
            rows = session.scalars(
                select(ComparisonPreset).order_by(
                    ComparisonPreset.updated_at.desc(),
                    ComparisonPreset.name.collate("NOCASE"),
                )
            ).all()
            return [self._view(row) for row in rows]

    def require(self, preset_id: str) -> dict[str, Any]:
        with self.read() as session:
            row = session.get(ComparisonPreset, preset_id)
            if row is None:
                raise RecordNotFoundError(
                    f"comparison preset not found: {preset_id}",
                    resource="comparison_preset",
                )
            return self._view(row)

    def delete(self, preset_id: str) -> dict[str, Any]:
        with self.write() as session:
            row = session.get(ComparisonPreset, preset_id)
            if row is None:
                raise RecordNotFoundError(
                    f"comparison preset not found: {preset_id}",
                    resource="comparison_preset",
                )
            session.delete(row)
        return {"preset_id": preset_id, "deleted": True}

    def _view(self, row: ComparisonPreset) -> dict[str, Any]:
        return {
            "id": row.id,
            "name": row.name,
            "description": row.description,
            "player_uids": list(row.player_uids_json or []),
            "weights": dict(row.weights_json) if row.weights_json else None,
            "role_profile": row.role_profile,
            "save_import_id": row.save_import_id,
            "created_at": row.created_at,
            "updated_at": row.updated_at,
        }
