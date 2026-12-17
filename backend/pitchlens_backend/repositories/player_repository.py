"""Player search / detail queries over the rebuildable snapshot cache."""

from __future__ import annotations

import threading
from collections.abc import Iterable, Iterator
from typing import Any

from sqlalchemy import cast, exists, func, select
from sqlalchemy import String
from sqlalchemy.sql import Select
from sqlalchemy.sql.elements import ColumnElement

from ..database.models import (
    FieldQuality,
    FieldVerification,
    Nation,
    Player,
    SavePlayerSnapshot,
)
from ..schemas.rpc import PlayerFilters, PlayerSearchParams
from .base import Repository
from .errors import RecordNotFoundError

_SNAPSHOT = SavePlayerSnapshot

# Columns returned for table rows.  Deliberately excludes attributes_json and
# contract_json: a search page must not ship 52 attributes per player.
_SEARCH_COLUMNS = (
    _SNAPSHOT.player_uid,
    _SNAPSHOT.name,
    _SNAPSHOT.age,
    _SNAPSHOT.nation_id,
    _SNAPSHOT.club_uid,
    _SNAPSHOT.club_name,
    _SNAPSHOT.primary_position,
    _SNAPSHOT.position_group,
    _SNAPSHOT.ca,
    _SNAPSHOT.pa,
    _SNAPSHOT.quality_status,
)

_SORT_COLUMNS = {
    "name": _SNAPSHOT.name.collate("NOCASE"),
    "age": _SNAPSHOT.age,
    "ca": _SNAPSHOT.ca,
    "pa": _SNAPSHOT.pa,
    "club_name": _SNAPSHOT.club_name.collate("NOCASE"),
    "primary_position": _SNAPSHOT.primary_position,
    "player_uid": _SNAPSHOT.player_uid,
}

_NUMERIC_SORTS = frozenset({"age", "ca", "pa", "player_uid"})

# Explicit column list for detail queries: ``select(Entity)`` would key the
# result rows by entity, not by attribute name.
_SNAPSHOT_COLUMNS = tuple(
    getattr(_SNAPSHOT, column.name) for column in _SNAPSHOT.__table__.columns
)


def _escape_like(term: str) -> str:
    return (
        term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    )


def _contains(column: ColumnElement[Any], term: str) -> ColumnElement[bool]:
    return column.like(f"%{_escape_like(term)}%", escape="\\")


def _positions_clause(codes: list[str]) -> ColumnElement[bool]:
    """Match a primary position or any natural/accomplished position."""
    natural = func.json_each(_SNAPSHOT.positions_json, "$.natural").table_valued(
        "value"
    ).alias("pos_natural")
    accomplished = func.json_each(
        _SNAPSHOT.positions_json, "$.accomplished"
    ).table_valued("value").alias("pos_accomplished")
    return (
        _SNAPSHOT.primary_position.in_(codes)
        | exists(select(natural.c.value).where(natural.c.value.in_(codes)))
        | exists(
            select(accomplished.c.value).where(accomplished.c.value.in_(codes))
        )
    )


def _apply_filters(stmt: Select[Any], filters: PlayerFilters) -> Select[Any]:
    if filters.query:
        term = filters.query.strip()
        if term:
            stmt = stmt.where(
                _contains(_SNAPSHOT.name, term)
                | _contains(_SNAPSHOT.club_name, term)
                | _contains(cast(_SNAPSHOT.player_uid, String), term)
            )
    if filters.age_min is not None:
        stmt = stmt.where(_SNAPSHOT.age >= filters.age_min)
    if filters.age_max is not None:
        stmt = stmt.where(_SNAPSHOT.age <= filters.age_max)
    if filters.ca_min is not None:
        stmt = stmt.where(_SNAPSHOT.ca >= filters.ca_min)
    if filters.ca_max is not None:
        stmt = stmt.where(_SNAPSHOT.ca <= filters.ca_max)
    if filters.pa_min is not None:
        stmt = stmt.where(_SNAPSHOT.pa >= filters.pa_min)
    if filters.pa_max is not None:
        stmt = stmt.where(_SNAPSHOT.pa <= filters.pa_max)
    if filters.nation_ids:
        stmt = stmt.where(_SNAPSHOT.nation_id.in_(filters.nation_ids))
    if filters.nation_name:
        term = filters.nation_name.strip()
        if term.startswith("#") and term[1:].isdigit():
            # Unmapped nations are displayed as "#<nation_id>"; let the same
            # placeholder filter them instead of silently matching nothing.
            stmt = stmt.where(_SNAPSHOT.nation_id == int(term[1:]))
        else:
            stmt = stmt.where(
                _SNAPSHOT.nation_id.in_(
                    select(Nation.nation_id).where(_contains(Nation.name, term))
                )
            )
    if filters.club_ids:
        stmt = stmt.where(_SNAPSHOT.club_uid.in_(filters.club_ids))
    if filters.club_name:
        stmt = stmt.where(_contains(_SNAPSHOT.club_name, filters.club_name))
    if filters.positions:
        stmt = stmt.where(_positions_clause(filters.positions))
    if filters.position_groups:
        stmt = stmt.where(
            _SNAPSHOT.position_group.in_([group.value for group in filters.position_groups])
        )
    return stmt


def _base_select(import_id: str) -> Select[Any]:
    return select(*_SEARCH_COLUMNS).select_from(_SNAPSHOT).where(
        _SNAPSHOT.save_import_id == import_id
    )


def _has_filters(filters: PlayerFilters) -> bool:
    return any(
        (
            filters.query,
            filters.age_min is not None,
            filters.age_max is not None,
            filters.nation_ids,
            filters.nation_name,
            filters.club_ids,
            filters.club_name,
            filters.positions,
            filters.position_groups,
            filters.ca_min is not None,
            filters.ca_max is not None,
            filters.pa_min is not None,
            filters.pa_max is not None,
        )
    )


def _sort_uids(
    rows: list[tuple[int, Any]], *, sort_by: str, descending: bool
) -> list[int]:
    """Order ``(player_uid, sort_key)`` pairs, NULLs last, uid ascending on ties.

    SQLite cannot combine the ordered index with a selective filter efficiently
    (it walks the whole ordered index and re-reads the table per row), so for
    filtered searches the matching keys are sorted here instead.  Filtered sets
    are small enough for this to stay well inside the page budget.
    """
    non_null: list[tuple[int, Any]] = []
    nulls: list[int] = []
    for player_uid, value in rows:
        if value is None:
            nulls.append(player_uid)
        else:
            non_null.append((player_uid, value))
    # Stable two-pass sort keeps ``player_uid`` ascending as the tie-breaker
    # regardless of the primary direction.
    non_null.sort(key=lambda item: item[0])
    if sort_by in _NUMERIC_SORTS:
        non_null.sort(key=lambda item: item[1], reverse=descending)
    else:
        non_null.sort(key=lambda item: str(item[1]).lower(), reverse=descending)
    nulls.sort()
    return [player_uid for player_uid, _ in non_null] + nulls


class PlayerRepository(Repository):
    """Read-only player queries and the export row stream."""

    def __init__(
        self, session_factory: Any, write_lock: threading.RLock | None = None
    ) -> None:
        super().__init__(session_factory, write_lock)

    # -- search ------------------------------------------------------------

    def search(
        self, import_id: str, params: PlayerSearchParams
    ) -> tuple[list[dict[str, Any]], int]:
        if _has_filters(params):
            return self._filtered_search(import_id, params)

        direction = (
            _SORT_COLUMNS[params.sort_by].desc()
            if params.sort_dir == "desc"
            else _SORT_COLUMNS[params.sort_by].asc()
        )
        stmt = (
            _base_select(import_id)
            .order_by(direction.nulls_last(), _SNAPSHOT.player_uid.asc())
            .limit(params.page_size)
            .offset((params.page - 1) * params.page_size)
        )
        count_stmt = (
            select(func.count())
            .select_from(_SNAPSHOT)
            .where(_SNAPSHOT.save_import_id == import_id)
        )
        with self.read() as session:
            total = int(session.scalar(count_stmt) or 0)
            rows = session.execute(stmt).mappings().all()
        nations = self.nation_names()
        items = []
        for row in rows:
            item = dict(row)
            item["nation_name"] = nations.get(item["nation_id"])
            items.append(item)
        return items, total

    def _filtered_search(
        self, import_id: str, params: PlayerSearchParams
    ) -> tuple[list[dict[str, Any]], int]:
        key_column = _SORT_COLUMNS[params.sort_by]
        key_stmt = _apply_filters(
            select(_SNAPSHOT.player_uid, key_column).select_from(_SNAPSHOT).where(
                _SNAPSHOT.save_import_id == import_id
            ),
            params,
        )
        with self.read() as session:
            key_rows = [
                (int(player_uid), value)
                for player_uid, value in session.execute(key_stmt).all()
            ]
            ordered = _sort_uids(
                key_rows, sort_by=params.sort_by, descending=params.sort_dir == "desc"
            )
            total = len(ordered)
            start = (params.page - 1) * params.page_size
            page_uids = ordered[start : start + params.page_size]
            rows = self._rows_for(session, import_id, page_uids)
        nations = self.nation_names()
        by_uid = {int(row["player_uid"]): dict(row) for row in rows}
        items = []
        for player_uid in page_uids:
            item = by_uid[player_uid]
            item["nation_name"] = nations.get(item["nation_id"])
            items.append(item)
        return items, total

    def _rows_for(
        self, session: Any, import_id: str, player_uids: list[int]
    ) -> list[dict[str, Any]]:
        if not player_uids:
            return []
        stmt = _base_select(import_id).where(_SNAPSHOT.player_uid.in_(player_uids))
        return [dict(row) for row in session.execute(stmt).mappings().all()]

    def nation_names(self) -> dict[int, str | None]:
        """All nation names in one cheap lookup (the table has a few hundred rows)."""
        with self.read() as session:
            rows = session.execute(select(Nation.nation_id, Nation.name)).all()
        return {int(nation_id): name for nation_id, name in rows}

    def count_snapshots(self, import_id: str) -> int:
        with self.read() as session:
            return int(
                session.scalar(
                    select(func.count(_SNAPSHOT.id)).where(
                        _SNAPSHOT.save_import_id == import_id
                    )
                )
                or 0
            )

    # -- detail ------------------------------------------------------------

    def snapshot(self, import_id: str, player_uid: int) -> dict[str, Any] | None:
        stmt = (
            select(
                *_SNAPSHOT_COLUMNS,
                Nation.name.label("nation_name"),
                Player.unique_id.label("unique_id"),
            )
            .select_from(_SNAPSHOT)
            .outerjoin(Nation, _SNAPSHOT.nation_id == Nation.nation_id)
            .outerjoin(Player, _SNAPSHOT.player_uid == Player.player_uid)
            .where(
                _SNAPSHOT.save_import_id == import_id,
                _SNAPSHOT.player_uid == player_uid,
            )
        )
        with self.read() as session:
            row = session.execute(stmt).mappings().first()
        return None if row is None else dict(row)

    def snapshots(
        self, import_id: str, player_uids: Iterable[int]
    ) -> dict[int, dict[str, Any]]:
        uids = list(dict.fromkeys(player_uids))
        if not uids:
            return {}
        stmt = (
            select(
                *_SNAPSHOT_COLUMNS,
                Nation.name.label("nation_name"),
                Player.unique_id.label("unique_id"),
            )
            .select_from(_SNAPSHOT)
            .outerjoin(Nation, _SNAPSHOT.nation_id == Nation.nation_id)
            .outerjoin(Player, _SNAPSHOT.player_uid == Player.player_uid)
            .where(
                _SNAPSHOT.save_import_id == import_id,
                _SNAPSHOT.player_uid.in_(uids),
            )
        )
        with self.read() as session:
            rows = session.execute(stmt).mappings().all()
        return {int(row["player_uid"]): dict(row) for row in rows}

    def require_snapshot(self, import_id: str, player_uid: int) -> dict[str, Any]:
        found = self.snapshot(import_id, player_uid)
        if found is None:
            raise RecordNotFoundError(
                f"player {player_uid} not found in import {import_id}",
                resource="player",
            )
        return found

    # -- field quality -----------------------------------------------------

    def quality_rows(
        self,
        import_id: str,
        *,
        entity_type: str | None = None,
        entity_uid: str | None = None,
    ) -> list[dict[str, Any]]:
        """Read field evidence, optionally scoped by exact entity identity.

        ``entity_uid`` is compared in SQL, never post-filtered in Python, so the
        aggregate row (``entity_uid='*'``) can never leak into a per-entity
        lookup.  Callers that need both concrete and aggregate rows (nation
        names) pass ``entity_uid=None`` and key the result themselves.
        """
        stmt = select(
            FieldQuality.entity_type,
            FieldQuality.entity_uid,
            FieldQuality.field_name,
            FieldQuality.status,
            FieldQuality.note,
        ).where(FieldQuality.save_import_id == import_id)
        if entity_type is not None:
            stmt = stmt.where(FieldQuality.entity_type == entity_type)
        if entity_uid is not None:
            stmt = stmt.where(FieldQuality.entity_uid == str(entity_uid))
        with self.read() as session:
            return [dict(row) for row in session.execute(stmt).mappings().all()]

    def nation_name_quality(self, import_id: str) -> dict[str, tuple[str, str | None]]:
        """Per-nation name status keyed by nation id (``*`` = aggregate).

        Intentionally unscoped: per-nation rows are preferred by the caller,
        while ``*`` is the fallback when a specific nation has no name row.
        """
        result: dict[str, tuple[str, str | None]] = {}
        for row in self.quality_rows(import_id, entity_type="nation"):
            if row["field_name"] != "name":
                continue
            result[str(row["entity_uid"])] = (str(row["status"]), row["note"])
        return result

    def aggregate_player_quality(
        self, import_id: str
    ) -> dict[str, tuple[str, str | None]]:
        """Contract-level player field evidence (``entity_uid='*'``)."""
        result: dict[str, tuple[str, str | None]] = {}
        for row in self.quality_rows(
            import_id, entity_type="player", entity_uid="*"
        ):
            result[str(row["field_name"])] = (str(row["status"]), row["note"])
        return result

    def player_field_quality(
        self, import_id: str, player_uid: int
    ) -> dict[str, tuple[str, str | None]]:
        result: dict[str, tuple[str, str | None]] = {}
        for row in self.quality_rows(
            import_id, entity_type="player", entity_uid=str(player_uid)
        ):
            result[str(row["field_name"])] = (str(row["status"]), row["note"])
        return result

    def field_provenance(self, import_id: str) -> dict[str, dict[str, Any]]:
        """Verification ledger for one import, keyed by ``entity.field``."""
        with self.read() as session:
            rows = session.execute(
                select(
                    FieldVerification.field_key,
                    FieldVerification.verification_state,
                    FieldVerification.verification_source,
                    FieldVerification.evidence_ref,
                    FieldVerification.inherited_from_build,
                    FieldVerification.field_signature,
                    FieldVerification.note,
                ).where(FieldVerification.save_import_id == import_id)
            ).mappings()
            return {str(row["field_key"]): dict(row) for row in rows}

    # -- export ------------------------------------------------------------

    def iter_export(
        self,
        import_id: str,
        filters: PlayerFilters | None = None,
        *,
        player_uids: list[int] | None = None,
    ) -> Iterator[dict[str, Any]]:
        stmt = (
            select(
                _SNAPSHOT.player_uid,
                _SNAPSHOT.name,
                _SNAPSHOT.age,
                _SNAPSHOT.nation_id,
                Nation.name.label("nation_name"),
                _SNAPSHOT.club_uid,
                _SNAPSHOT.club_name,
                _SNAPSHOT.primary_position,
                _SNAPSHOT.position_group,
                _SNAPSHOT.ca,
                _SNAPSHOT.pa,
                _SNAPSHOT.quality_status,
                _SNAPSHOT.attributes_json,
                _SNAPSHOT.contract_json,
                _SNAPSHOT.contract_end_date,
                Player.unique_id.label("unique_id"),
            )
            .select_from(_SNAPSHOT)
            .outerjoin(Nation, _SNAPSHOT.nation_id == Nation.nation_id)
            .outerjoin(Player, _SNAPSHOT.player_uid == Player.player_uid)
            .where(_SNAPSHOT.save_import_id == import_id)
        )
        if filters is not None:
            stmt = _apply_filters(stmt, filters)
        if player_uids:
            stmt = stmt.where(_SNAPSHOT.player_uid.in_(player_uids))
        stmt = stmt.order_by(_SNAPSHOT.name.collate("NOCASE").nulls_last(), _SNAPSHOT.player_uid)
        with self.read() as session:
            result = session.execute(stmt.execution_options(yield_per=500))
            for row in result.mappings():
                yield dict(row)
