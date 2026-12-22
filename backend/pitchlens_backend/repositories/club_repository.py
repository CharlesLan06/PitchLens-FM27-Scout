"""Club lookup and squad queries over the rebuildable snapshot cache."""

from __future__ import annotations

import threading
import unicodedata
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.sql.elements import ColumnElement

from ..database.models import Club, Nation, SavePlayerSnapshot
from .base import Repository

_SNAPSHOT = SavePlayerSnapshot


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _contains(column: ColumnElement[Any], term: str) -> ColumnElement[bool]:
    return column.like(f"%{_escape_like(term)}%", escape="\\")


def _normalise(value: str | None) -> str:
    if not value:
        return ""
    return unicodedata.normalize("NFKC", value).strip().casefold()


class ClubRepository(Repository):
    """Read-only club search and club squad queries scoped to one import."""

    def __init__(self, session_factory: Any, write_lock: threading.RLock | None = None) -> None:
        super().__init__(session_factory, write_lock)

    def search_clubs(
        self, import_id: str, query: str | None, limit: int = 12
    ) -> list[dict[str, Any]]:
        term = (query or "").strip()
        player_count = func.count(_SNAPSHOT.id).label("player_count")
        snapshot_name = func.max(_SNAPSHOT.club_name).label("snapshot_club_name")
        club_name = func.max(Club.name).label("club_table_name")
        short_name = func.max(Club.short_name).label("short_name")
        stmt = (
            select(
                _SNAPSHOT.club_uid.label("club_uid"),
                snapshot_name,
                club_name,
                short_name,
                player_count,
            )
            .select_from(_SNAPSHOT)
            .outerjoin(Club, Club.club_uid == _SNAPSHOT.club_uid)
            .where(
                _SNAPSHOT.save_import_id == import_id,
                _SNAPSHOT.club_uid.is_not(None),
            )
            .group_by(_SNAPSHOT.club_uid)
        )
        if term:
            stmt = stmt.where(
                or_(
                    _contains(_SNAPSHOT.club_name, term),
                    _contains(Club.name, term),
                    _contains(Club.short_name, term),
                )
            ).limit(250)
        else:
            stmt = stmt.order_by(player_count.desc(), _SNAPSHOT.club_uid.asc()).limit(limit)
        with self.read() as session:
            rows = [dict(row) for row in session.execute(stmt).mappings().all()]

        items: list[dict[str, Any]] = []
        for row in rows:
            display_name = (
                row.get("club_table_name")
                or row.get("snapshot_club_name")
                or row.get("short_name")
                or f"俱乐部 #{row['club_uid']}"
            )
            items.append(
                {
                    "club_uid": int(row["club_uid"]),
                    "name": display_name,
                    "short_name": row.get("short_name") or row.get("snapshot_club_name"),
                    "player_count": int(row["player_count"] or 0),
                }
            )
        if not term:
            return items[:limit]

        needle = _normalise(term)
        for item, row in zip(items, rows):
            item["snapshot_name"] = row.get("snapshot_club_name")

        def _rank(item: dict[str, Any]) -> tuple[int, int, int, str]:
            short = _normalise(item.get("short_name"))
            name = _normalise(item.get("name"))
            snapshot = _normalise(item.get("snapshot_name"))
            if short and short == needle:
                tier = 0
            elif name == needle or snapshot == needle:
                tier = 1
            elif short and short.startswith(needle):
                tier = 2
            elif name.startswith(needle) or snapshot.startswith(needle):
                tier = 3
            elif short and needle in short:
                tier = 4
            else:
                tier = 5
            return (tier, -int(item["player_count"]), len(name), name)

        items.sort(key=_rank)
        for item in items:
            item.pop("snapshot_name", None)
        return items[:limit]

    def squad(
        self,
        import_id: str,
        *,
        club_uid: int | None = None,
        club_name: str | None = None,
    ) -> dict[str, Any] | None:
        stmt = (
            select(
                _SNAPSHOT.player_uid,
                _SNAPSHOT.name,
                _SNAPSHOT.age,
                _SNAPSHOT.nation_id,
                _SNAPSHOT.club_uid,
                _SNAPSHOT.club_name,
                _SNAPSHOT.primary_position,
                _SNAPSHOT.position_group,
                _SNAPSHOT.positions_json,
                _SNAPSHOT.attributes_json,
                _SNAPSHOT.ca,
                _SNAPSHOT.pa,
                _SNAPSHOT.quality_status,
                _SNAPSHOT.contract_end_date,
                Nation.name.label("nation_name"),
                Club.name.label("club_table_name"),
                Club.short_name.label("club_short_name"),
                Club.reputation.label("club_reputation"),
                Club.last_league_position.label("club_last_league_position"),
            )
            .select_from(_SNAPSHOT)
            .outerjoin(Nation, Nation.nation_id == _SNAPSHOT.nation_id)
            .outerjoin(Club, Club.club_uid == _SNAPSHOT.club_uid)
            .where(_SNAPSHOT.save_import_id == import_id)
        )
        if club_uid is not None:
            stmt = stmt.where(_SNAPSHOT.club_uid == club_uid)
        elif club_name:
            stmt = stmt.where(_SNAPSHOT.club_name == club_name)
        else:
            raise ValueError("club_uid or club_name is required")
        stmt = stmt.order_by(
            _SNAPSHOT.name.collate("NOCASE").nulls_last(), _SNAPSHOT.player_uid.asc()
        )
        with self.read() as session:
            rows = [dict(row) for row in session.execute(stmt).mappings().all()]
        if not rows:
            return None
        first = rows[0]
        display_name = (
            first.get("club_table_name")
            or first.get("club_name")
            or first.get("club_short_name")
            or (f"俱乐部 #{club_uid}" if club_uid is not None else "俱乐部")
        )
        club = {
            "club_uid": first.get("club_uid") if first.get("club_uid") is not None else club_uid,
            "name": display_name,
            "short_name": first.get("club_short_name") or first.get("club_name"),
            "reputation": first.get("club_reputation"),
            "last_league_position": first.get("club_last_league_position"),
            "player_count": len(rows),
        }
        return {"club": club, "rows": rows}


__all__ = ["ClubRepository"]
