"""User shortlist persistence."""

from __future__ import annotations

import threading
import uuid
from typing import Any

from sqlalchemy import delete, func, select

from ..database.models import Player, Shortlist, ShortlistMember
from ..services.import_service import utc_now
from .base import Repository
from .errors import ConflictError, RecordNotFoundError


class ShortlistRepository(Repository):
    """Shortlists are user data, never part of the rebuildable cache."""

    def __init__(
        self, session_factory: Any, write_lock: threading.RLock | None = None
    ) -> None:
        super().__init__(session_factory, write_lock)

    def create(self, name: str, description: str | None = None) -> dict[str, Any]:
        clean_name = name.strip()
        if not clean_name:
            raise ConflictError("shortlist name must not be blank")
        shortlist_id = str(uuid.uuid4())
        now = utc_now()
        with self.write() as session:
            session.add(
                Shortlist(
                    id=shortlist_id,
                    name=clean_name,
                    description=description,
                    created_at=now,
                    updated_at=now,
                )
            )
        return self.require(shortlist_id)

    def list(self, *, include_members: bool = False) -> list[dict[str, Any]]:
        with self.read() as session:
            rows = session.scalars(
                select(Shortlist).order_by(
                    Shortlist.created_at.desc(), Shortlist.name.collate("NOCASE")
                )
            ).all()
            summaries = [self._summary(session, row) for row in rows]
        if include_members:
            for summary in summaries:
                summary["members"] = self._members(summary["id"])
        return summaries

    def get(self, shortlist_id: str, *, include_members: bool = True) -> dict[str, Any]:
        return self.require(shortlist_id, include_members=include_members)

    def require(
        self, shortlist_id: str, *, include_members: bool = True
    ) -> dict[str, Any]:
        with self.read() as session:
            row = session.get(Shortlist, shortlist_id)
            if row is None:
                raise RecordNotFoundError(
                    f"shortlist not found: {shortlist_id}", resource="shortlist"
                )
            summary = self._summary(session, row)
        if include_members:
            summary["members"] = self._members(shortlist_id)
        return summary

    def add_member(
        self, shortlist_id: str, player_uid: int, note: str | None = None
    ) -> dict[str, Any]:
        now = utc_now()
        with self.write() as session:
            shortlist = session.get(Shortlist, shortlist_id)
            if shortlist is None:
                raise RecordNotFoundError(
                    f"shortlist not found: {shortlist_id}", resource="shortlist"
                )
            if session.get(Player, player_uid) is None:
                raise RecordNotFoundError(
                    f"player not found: {player_uid}", resource="player"
                )
            existing = session.get(ShortlistMember, (shortlist_id, player_uid))
            if existing is not None:
                raise ConflictError(
                    f"player {player_uid} is already in shortlist {shortlist_id}"
                )
            session.add(
                ShortlistMember(
                    shortlist_id=shortlist_id,
                    player_uid=player_uid,
                    added_at=now,
                    note=note,
                )
            )
            shortlist.updated_at = now
        member = self._member(shortlist_id, player_uid)
        if member is None:  # pragma: no cover - the write above guarantees it
            raise RecordNotFoundError("shortlist member vanished after insert")
        return member

    def remove_member(self, shortlist_id: str, player_uid: int) -> dict[str, Any]:
        now = utc_now()
        with self.write() as session:
            shortlist = session.get(Shortlist, shortlist_id)
            if shortlist is None:
                raise RecordNotFoundError(
                    f"shortlist not found: {shortlist_id}", resource="shortlist"
                )
            result = session.execute(
                delete(ShortlistMember).where(
                    ShortlistMember.shortlist_id == shortlist_id,
                    ShortlistMember.player_uid == player_uid,
                )
            )
            if result.rowcount == 0:
                raise RecordNotFoundError(
                    f"player {player_uid} is not in shortlist {shortlist_id}",
                    resource="shortlist_member",
                )
            shortlist.updated_at = now
        return {"shortlist_id": shortlist_id, "player_uid": player_uid, "removed": True}

    def delete(self, shortlist_id: str) -> dict[str, Any]:
        with self.write() as session:
            row = session.get(Shortlist, shortlist_id)
            if row is None:
                raise RecordNotFoundError(
                    f"shortlist not found: {shortlist_id}", resource="shortlist"
                )
            session.delete(row)
        return {"shortlist_id": shortlist_id, "deleted": True}

    # -- helpers -----------------------------------------------------------

    def _summary(self, session: Any, row: Shortlist) -> dict[str, Any]:
        member_count = int(
            session.scalar(
                select(func.count(ShortlistMember.player_uid)).where(
                    ShortlistMember.shortlist_id == row.id
                )
            )
            or 0
        )
        return {
            "id": row.id,
            "name": row.name,
            "description": row.description,
            "created_at": row.created_at,
            "updated_at": row.updated_at,
            "member_count": member_count,
            "members": [],
        }

    def _members(self, shortlist_id: str) -> list[dict[str, Any]]:
        with self.read() as session:
            rows = session.execute(
                select(
                    ShortlistMember.player_uid,
                    ShortlistMember.note,
                    ShortlistMember.added_at,
                    Player.name,
                )
                .select_from(ShortlistMember)
                .outerjoin(Player, ShortlistMember.player_uid == Player.player_uid)
                .where(ShortlistMember.shortlist_id == shortlist_id)
                .order_by(ShortlistMember.added_at.asc(), ShortlistMember.player_uid)
            ).mappings()
            return [dict(row) for row in rows]

    def _member(self, shortlist_id: str, player_uid: int) -> dict[str, Any] | None:
        with self.read() as session:
            row = session.execute(
                select(
                    ShortlistMember.player_uid,
                    ShortlistMember.note,
                    ShortlistMember.added_at,
                    Player.name,
                )
                .select_from(ShortlistMember)
                .outerjoin(Player, ShortlistMember.player_uid == Player.player_uid)
                .where(
                    ShortlistMember.shortlist_id == shortlist_id,
                    ShortlistMember.player_uid == player_uid,
                )
            ).mappings().first()
            return None if row is None else dict(row)
