"""Transactional, streaming save import.

Guarantees
----------
* The source save is never opened for writing.  It is hashed, copied to a
  controlled temp directory, and the copy is parsed.
* The copy's hash must equal the source hash, and the source's size/mtime must be
  unchanged, otherwise the import aborts.
* All data writes happen in one SQLite transaction.  A failure rolls everything
  back and writes a single ``save_imports`` row with ``status=failed``.
* Players are streamed through a bounded chunk buffer.  The service never
  constructs a full normalized player list, so peak memory stays close to
  fmsave's decode peak.
* Re-importing the same file hash returns the existing ready import.  A SQLite
  partial unique index also enforces this under concurrency.
"""

from __future__ import annotations

import hashlib
import logging
import shutil
import tempfile
import time
import uuid
from collections import Counter
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Callable

from pydantic import ValidationError
from sqlalchemy import func, insert, select, update
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database.models import (
    Club,
    FieldQuality,
    Nation,
    Player,
    SaveImport,
    SavePlayerSnapshot,
)
from ..parser.errors import (
    ImportCancelledError,
    ImportFailedError,
    SaveChangedDuringCopyError,
    SaveNotFoundError,
    SectionDecodeError,
    UnsupportedSaveVersionError,
)
from ..parser.fmsave_adapter import FmSaveAdapter
from ..parser.version_detector import VersionInfo
from ..schemas.club import ClubSchema
from ..schemas.enums import EntityType, FieldStatus, ImportStatus
from ..schemas.imports import (
    ImportCountsSchema,
    ImportTimingsSchema,
    QualitySummarySchema,
    SaveImportSchema,
)
from ..schemas.nation import NationSchema
from ..schemas.player import PlayerSchema
from ..utils.memory import MemoryProbe, MemoryStats, elapsed_ms
from .field_verification import (
    VerificationLedgerRow,
    ensure_baseline_anchors,
    resolve_field_verifications,
    write_import_verifications,
)
from .nation_mapping import nation_name_quality_rows
from .nation_name_resolver import NationNameResolver, load_default_nation_resolver

logger = logging.getLogger(__name__)

SessionFactory = Callable[[], Session]
AdapterFactory = Callable[[Path], FmSaveAdapter]
ProgressCallback = Callable[[str, int], None]
CancelCheck = Callable[[], bool]

ZERO_COUNTS = {
    "players": 0,
    "clubs": 0,
    "nations": 0,
    "snapshots": 0,
    "field_quality_rows": 0,
}
ZERO_QUALITY = {
    "verified": 0,
    "unconfirmed": 0,
    "missing": 0,
    "not_applicable": 0,
}


def utc_now() -> datetime:
    """Naive UTC timestamp, matching SQLite's storage convention."""
    return datetime.now(UTC).replace(tzinfo=None)


@dataclass(frozen=True)
class ImportConfig:
    """Tunables for :class:`ImportService`."""

    chunk_size: int = 1000
    copy_chunk_bytes: int = 1 << 20
    max_error_chars: int = 8000
    measure_memory: bool = False
    keep_temp: bool = False
    temp_root: Path | None = None

    def __post_init__(self) -> None:
        if not 1 <= self.chunk_size <= 10_000:
            raise ValueError("chunk_size must be between 1 and 10000")
        if self.copy_chunk_bytes < 4096:
            raise ValueError("copy_chunk_bytes must be at least 4096")
        if self.max_error_chars < 128:
            raise ValueError("max_error_chars must be at least 128")


@dataclass
class _ImportState:
    import_id: str
    source_path: Path
    file_hash: str
    file_size: int
    started_at: datetime
    source_stat: Any
    timings: ImportTimingsSchema
    version: VersionInfo | None = None
    adapter: FmSaveAdapter | None = None
    memory: MemoryStats | None = None
    # (nation_id, database_id) pairs, used to write per-nation name evidence.
    nations: list[tuple[int, int | None]] = field(default_factory=list)
    # Nations that actually have at least one player in this save.  Unmapped
    # nations outside this set are historical entries -> not_applicable evidence
    # instead of a fake data gap.
    nations_with_players: set[int] = field(default_factory=set)


class ImportService:
    """Import one save file into a transactional SQLite snapshot."""

    def __init__(
        self,
        session_factory: SessionFactory,
        *,
        config: ImportConfig | None = None,
        adapter_factory: AdapterFactory | None = None,
        progress: ProgressCallback | None = None,
        cancel_check: CancelCheck | None = None,
        nation_names: NationNameResolver | None = None,
    ) -> None:
        self._session_factory = session_factory
        self.config = config or ImportConfig()
        self._adapter_factory = adapter_factory or FmSaveAdapter.open
        self._progress = progress
        self._cancel_check = cancel_check
        self._nation_names = (
            nation_names if nation_names is not None else load_default_nation_resolver()
        )

    # -- progress / cancellation ------------------------------------------

    def _emit(self, stage: str, percent: float) -> None:
        if self._progress is None:
            return
        clamped = max(0, min(100, int(round(percent))))
        self._progress(stage, clamped)

    def _check_cancelled(self, *, stage: str | None = None) -> None:
        if self._cancel_check is None or not self._cancel_check():
            return
        suffix = f" during {stage}" if stage else ""
        raise ImportCancelledError(f"import cancelled by caller{suffix}")

    def schema_from_row(
        self, row: SaveImport, *, duplicate: bool = False
    ) -> SaveImportSchema:
        """Public adapter from an ORM row to the wire summary (used by repos)."""
        return self._schema_from_row(row, duplicate=duplicate)

    # -- public API --------------------------------------------------------

    def find_ready_by_hash(self, file_hash: str) -> SaveImportSchema | None:
        """Return the existing ready import for a source hash, if any."""
        with self._session_factory() as session:
            row = session.scalar(
                select(SaveImport)
                .where(
                    SaveImport.file_hash == file_hash,
                    SaveImport.status == ImportStatus.READY.value,
                )
                .order_by(SaveImport.completed_at.desc())
                .limit(1)
            )
            if row is None:
                return None
            return self._schema_from_row(row, duplicate=True)

    def get_import(self, import_id: str) -> SaveImportSchema | None:
        with self._session_factory() as session:
            row = session.get(SaveImport, import_id)
            return None if row is None else self._schema_from_row(row)

    def import_save(self, source: str | Path) -> SaveImportSchema:
        """Import ``source`` atomically and return its summary."""
        total_start = time.perf_counter()
        source_path = Path(source).expanduser()
        if not source_path.is_file():
            raise SaveNotFoundError(f"save file does not exist: {source_path}")

        self._check_cancelled(stage="start")
        source_stat = source_path.stat()
        self._emit("hashing", 1)
        file_hash, file_size = hash_file(source_path, chunk_size=self.config.copy_chunk_bytes)
        self._check_cancelled(stage="hashing")
        duplicate = self.find_ready_by_hash(file_hash)
        if duplicate is not None:
            self._emit("done", 100)
            return duplicate
        self._emit("checking", 4)

        state = _ImportState(
            import_id=str(uuid.uuid4()),
            source_path=source_path,
            file_hash=file_hash,
            file_size=file_size,
            started_at=utc_now(),
            source_stat=source_stat,
            timings=ImportTimingsSchema(),
        )
        temp_dir: Path | None = None
        probe: MemoryProbe | None = None

        try:
            temp_dir = self._make_temp_dir(state.import_id)
            temp_path = temp_dir / "source.fm"

            self._check_cancelled(stage="copy")
            self._emit("copying", 6)
            copy_start = time.perf_counter()
            copied_hash, copied_size = copy_and_hash(
                source_path, temp_path, chunk_size=self.config.copy_chunk_bytes
            )
            state.timings.copy_ms = elapsed_ms(copy_start)
            after = source_path.stat()
            if (
                copied_hash != file_hash
                or copied_size != file_size
                or after.st_size != source_stat.st_size
                or after.st_mtime_ns != source_stat.st_mtime_ns
            ):
                raise SaveChangedDuringCopyError(
                    "source save changed while it was being copied; import aborted"
                )
            self._emit("copying", 10)

            if self.config.measure_memory:
                probe = MemoryProbe()
                probe.__enter__()

            self._check_cancelled(stage="version detection")
            self._emit("detecting", 12)
            detect_start = time.perf_counter()
            state.adapter = self._adapter_factory(temp_path)
            state.version = state.adapter.version
            state.timings.detect_ms = elapsed_ms(detect_start)
            if not (state.version.is_supported or state.version.is_experimental):
                raise UnsupportedSaveVersionError(
                    f"{state.version.game} build {state.version.build or 'unknown'} "
                    "is outside the supported import policy",
                    game=state.version.game,
                    build=state.version.build,
                )
            self._emit("detecting", 16)

            with self._session_factory() as session:
                with session.begin():
                    self._insert_import_row(session, state)

                    self._check_cancelled(stage="nations")
                    self._emit("nations", 18)
                    nations_start = time.perf_counter()
                    nations = self._insert_nations(session, state)
                    state.timings.nations_ms = elapsed_ms(nations_start)
                    self._emit("nations", 22)

                    self._check_cancelled(stage="clubs")
                    self._emit("clubs", 24)
                    clubs_start = time.perf_counter()
                    clubs = self._insert_clubs(session, state)
                    state.timings.clubs_ms = elapsed_ms(clubs_start)
                    self._emit("clubs", 28)

                    self._check_cancelled(stage="players")
                    self._emit("players", 30)
                    players_start = time.perf_counter()
                    players, snapshots = self._insert_players(session, state)
                    state.timings.players_ms = elapsed_ms(players_start)
                    self._emit("players", 86)

                    self._check_cancelled(stage="field quality")
                    self._emit("quality", 90)
                    finalize_start = time.perf_counter()
                    field_quality_rows, quality = self._insert_field_quality(
                        session, state
                    )
                    if probe is not None:
                        state.memory = probe.stop()
                    state.timings.finalize_ms = elapsed_ms(finalize_start)
                    state.timings.total_ms = elapsed_ms(total_start)
                    self._emit("quality", 96)

                    counts = ImportCountsSchema(
                        players=players,
                        clubs=clubs,
                        nations=nations,
                        snapshots=snapshots,
                        field_quality_rows=field_quality_rows,
                    )
                    self._check_cancelled(stage="finalizing")
                    self._emit("finalizing", 98)
                    self._mark_ready(session, state, counts, quality)

            self._emit("done", 100)
            return self._load_required(state.import_id)
        except IntegrityError as exc:
            # A concurrent import may have won the partial-unique-hash race.
            existing = self.find_ready_by_hash(file_hash)
            if existing is not None:
                self._emit("done", 100)
                return existing
            message = self._error_message(exc)
            self._record_failure(state, message)
            raise ImportFailedError(state.import_id, message) from exc
        except ImportCancelledError as exc:
            self._record_failure(state, self._error_message(exc))
            raise
        except ImportFailedError:
            raise
        except Exception as exc:  # noqa: BLE001 - convert to a domain failure
            message = self._error_message(exc)
            self._record_failure(state, message)
            raise ImportFailedError(state.import_id, message) from exc
        finally:
            if probe is not None:
                probe.stop()
            if state.adapter is not None:
                state.adapter.close()
            if temp_dir is not None and not self.config.keep_temp:
                shutil.rmtree(temp_dir, ignore_errors=True)

    # -- phase: setup ------------------------------------------------------

    def _make_temp_dir(self, import_id: str) -> Path:
        root = self.config.temp_root or Path(tempfile.gettempdir())
        root.mkdir(parents=True, exist_ok=True)
        return Path(
            tempfile.mkdtemp(
                prefix=f"pitchlens-import-{import_id[:8]}-",
                dir=str(root),
            )
        )

    def _error_message(self, exc: BaseException) -> str:
        message = f"{type(exc).__name__}: {exc}".strip()
        return message[: self.config.max_error_chars]

    def _load_required(self, import_id: str) -> SaveImportSchema:
        schema = self.get_import(import_id)
        if schema is None:
            raise ImportFailedError(import_id, "import completed but its row is missing")
        return schema

    # -- phase: import row -------------------------------------------------

    def _insert_import_row(self, session: Session, state: _ImportState) -> None:
        version = state.version
        if version is None:
            raise RuntimeError("version must be detected before the import row is written")
        session.execute(
            insert(SaveImport).values(
                id=state.import_id,
                file_hash=state.file_hash,
                file_name=state.source_path.name[:255],
                file_size_bytes=state.file_size,
                game_version=version.game,
                build=version.build,
                build_number=version.build_number,
                known_build=version.known_build,
                is_experimental=version.is_experimental,
                status=ImportStatus.RUNNING.value,
                started_at=state.started_at,
                completed_at=None,
                error_message=None,
                fmsave_version=state.adapter.fmsave_version if state.adapter else None,
                adapter_version=state.adapter.adapter_version if state.adapter else None,
                game_date=version.game_date,
                db_version=version.db_version,
                counts_json=dict(ZERO_COUNTS),
                quality_json=dict(ZERO_QUALITY),
                timings_json=state.timings.model_dump(mode="json"),
                warnings_json=list(state.adapter.warnings) if state.adapter else [],
                peak_memory_bytes=None,
            )
        )

    def _mark_ready(
        self,
        session: Session,
        state: _ImportState,
        counts: ImportCountsSchema,
        quality: QualitySummarySchema,
    ) -> None:
        version = state.version
        assert version is not None  # established by the caller
        session.execute(
            update(SaveImport)
            .where(SaveImport.id == state.import_id)
            .values(
                status=ImportStatus.READY.value,
                completed_at=utc_now(),
                known_build=version.known_build,
                is_experimental=version.is_experimental,
                game_date=version.game_date,
                db_version=version.db_version,
                build=version.build,
                build_number=version.build_number,
                fmsave_version=state.adapter.fmsave_version if state.adapter else None,
                adapter_version=state.adapter.adapter_version if state.adapter else None,
                counts_json=counts.model_dump(mode="json"),
                quality_json=quality.model_dump(mode="json"),
                timings_json=state.timings.model_dump(mode="json"),
                warnings_json=list(state.adapter.warnings) if state.adapter else [],
                peak_memory_bytes=(
                    state.memory.peak_traced_bytes if state.memory is not None else None
                ),
                error_message=None,
            )
        )

    # -- phase: nations ----------------------------------------------------

    def _insert_nations(self, session: Session, state: _ImportState) -> int:
        adapter = self._require_adapter(state)
        buffer: list[dict[str, Any]] = []
        count = 0
        now = utc_now()
        for raw in adapter.iter_nations():
            nation = NationSchema.model_validate(raw)
            name = (
                self._nation_names.resolve(nation.database_id)
                if self._nation_names is not None
                else nation.name
            )
            buffer.append(
                {
                    "nation_id": nation.nation_id,
                    "database_id": nation.database_id,
                    "name": name,
                    "last_seen_import_id": state.import_id,
                    "updated_at": now,
                }
            )
            state.nations.append((nation.nation_id, nation.database_id))
            count += 1
            if len(buffer) >= self.config.chunk_size:
                self._upsert_nations(session, state, buffer)
                buffer.clear()
        if buffer:
            self._upsert_nations(session, state, buffer)
        return count

    def _upsert_nations(
        self, session: Session, state: _ImportState, rows: list[dict[str, Any]]
    ) -> None:
        statement = sqlite_insert(Nation)
        statement = statement.on_conflict_do_update(
            index_elements=[Nation.nation_id],
            set_={
                "database_id": statement.excluded.database_id,
                # Do not erase a name supplied by an external name map.
                "name": func.coalesce(statement.excluded.name, Nation.name),
                "last_seen_import_id": statement.excluded.last_seen_import_id,
                "updated_at": statement.excluded.updated_at,
            },
        )
        # executemany (one compiled statement) instead of a giant multi-VALUES
        # statement: materially faster and keeps the bind count bounded.
        session.execute(statement, rows)

    # -- phase: clubs ------------------------------------------------------

    def _insert_clubs(self, session: Session, state: _ImportState) -> int:
        adapter = self._require_adapter(state)
        buffer: list[dict[str, Any]] = []
        count = 0
        now = utc_now()
        for raw in adapter.iter_clubs():
            club = ClubSchema.model_validate(raw)
            buffer.append(
                {
                    "club_uid": club.club_uid,
                    "unique_id": club.unique_id,
                    "name": club.name,
                    "short_name": club.short_name,
                    "nation_id": club.nation_id,
                    "fa_nation_id": club.fa_nation_id,
                    "city_id": club.city_id,
                    "reputation": club.reputation,
                    "last_league_position": club.last_league_position,
                    "parent_club_uid": club.parent_club_uid,
                    "parent_club_name": club.parent_club_name,
                    "teams_json": [team.model_dump(mode="json") for team in club.teams],
                    "gender_json": (
                        club.gender.model_dump(mode="json")
                        if club.gender is not None
                        else None
                    ),
                    "last_seen_import_id": state.import_id,
                    "updated_at": now,
                }
            )
            count += 1
            if len(buffer) >= self.config.chunk_size:
                self._upsert_clubs(session, state, buffer)
                buffer.clear()
        if buffer:
            self._upsert_clubs(session, state, buffer)
        return count

    def _upsert_clubs(
        self, session: Session, state: _ImportState, rows: list[dict[str, Any]]
    ) -> None:
        statement = sqlite_insert(Club)
        statement = statement.on_conflict_do_update(
            index_elements=[Club.club_uid],
            set_={
                "unique_id": statement.excluded.unique_id,
                "name": statement.excluded.name,
                "short_name": statement.excluded.short_name,
                "nation_id": statement.excluded.nation_id,
                "fa_nation_id": statement.excluded.fa_nation_id,
                "city_id": statement.excluded.city_id,
                "reputation": statement.excluded.reputation,
                "last_league_position": statement.excluded.last_league_position,
                "parent_club_uid": statement.excluded.parent_club_uid,
                "parent_club_name": statement.excluded.parent_club_name,
                "teams_json": statement.excluded.teams_json,
                "gender_json": statement.excluded.gender_json,
                "last_seen_import_id": statement.excluded.last_seen_import_id,
                "updated_at": statement.excluded.updated_at,
            },
        )
        session.execute(statement, rows)

    # -- phase: players + snapshots ---------------------------------------

    def _insert_players(
        self, session: Session, state: _ImportState
    ) -> tuple[int, int]:
        adapter = self._require_adapter(state)
        player_rows: list[dict[str, Any]] = []
        snapshot_rows: list[dict[str, Any]] = []
        players = 0
        snapshots = 0
        now = utc_now()
        hint = getattr(adapter, "player_count_hint", None)
        total_hint = hint() if callable(hint) else None
        for raw in adapter.iter_players():
            try:
                player = PlayerSchema.model_validate(raw)
            except ValidationError as exc:
                uid = raw.get("player_uid")
                raise SectionDecodeError(
                    "players",
                    f"player {uid!r} violates the data contract: {exc.errors()[:3]}",
                ) from exc

            if player.nation is not None:
                state.nations_with_players.add(player.nation.nation_id)
            player_rows.append(
                {
                    "player_uid": player.player_uid,
                    "unique_id": player.unique_id,
                    "name": player.name,
                    "first_seen_import_id": state.import_id,
                    "last_seen_import_id": state.import_id,
                    "created_at": now,
                    "updated_at": now,
                }
            )
            snapshot_rows.append(self._snapshot_row(player, state.import_id, now))
            players += 1
            snapshots += 1
            if len(player_rows) >= self.config.chunk_size:
                self._flush_player_chunk(
                    session, state, player_rows, snapshot_rows
                )
                player_rows.clear()
                snapshot_rows.clear()
                self._check_cancelled(stage="players")
                if total_hint:
                    self._emit("players", 30 + 55 * players / total_hint)
        if player_rows:
            self._flush_player_chunk(session, state, player_rows, snapshot_rows)
        return players, snapshots

    def _snapshot_row(
        self, player: PlayerSchema, import_id: str, created_at: datetime
    ) -> dict[str, Any]:
        hot = player.hot_attribute_values()
        return {
            "save_import_id": import_id,
            "player_uid": player.player_uid,
            "name": player.name,
            "age": player.age,
            "nation_id": player.nation.nation_id if player.nation is not None else None,
            "club_uid": player.club_uid,
            "club_name": player.club_name,
            "primary_position": player.positions.primary_position,
            "position_group": player.positions.group.value,
            "positions_json": player.positions.model_dump(mode="json"),
            "ca": player.ability.current,
            "pa": player.ability.potential,
            "attributes_json": player.attributes.model_dump(mode="json"),
            "contract_json": (
                player.contract.model_dump(mode="json")
                if player.contract is not None
                else None
            ),
            "contract_end_date": (
                player.contract.expiry if player.contract is not None else None
            ),
            "quality_status": _snapshot_quality(player).value,
            **hot,
            "created_at": created_at,
        }

    def _flush_player_chunk(
        self,
        session: Session,
        state: _ImportState,
        player_rows: list[dict[str, Any]],
        snapshot_rows: list[dict[str, Any]],
    ) -> None:
        player_statement = sqlite_insert(Player)
        player_statement = player_statement.on_conflict_do_update(
            index_elements=[Player.player_uid],
            set_={
                "unique_id": player_statement.excluded.unique_id,
                "name": player_statement.excluded.name,
                "last_seen_import_id": player_statement.excluded.last_seen_import_id,
                "updated_at": player_statement.excluded.updated_at,
            },
        )
        session.execute(player_statement, player_rows)
        session.execute(insert(SavePlayerSnapshot), snapshot_rows)

    # -- phase: field quality ---------------------------------------------

    def _insert_field_quality(
        self, session: Session, state: _ImportState
    ) -> tuple[int, QualitySummarySchema]:
        adapter = self._require_adapter(state)
        evidence = adapter.aggregate_field_evidence() + adapter.section_evidence()
        ledger: list[VerificationLedgerRow] = []
        if state.version is not None:
            # Build anchors (existing manual / fmsave evidence) are seeded
            # idempotently; per-field statuses then come from the resolver,
            # which applies exact-build evidence, user overrides and
            # cross-build inheritance in that order.
            anchors = ensure_baseline_anchors(session)
            evidence, ledger = resolve_field_verifications(
                evidence,
                game=state.version.game,
                build=state.version.build or "",
                build_number=state.version.build_number or 0,
                anchors=anchors,
            )
        rows: list[dict[str, Any]] = []
        counts: Counter[str] = Counter()
        for item in evidence:
            # fmsave cannot decode nation names at all.  Replace its aggregate
            # "missing" row with evidence derived from the external name map.
            if (
                self._nation_names is not None
                and item.entity == EntityType.NATION
                and item.field_name == "name"
            ):
                continue
            counts[item.status.value] += 1
            rows.append(
                {
                    "save_import_id": state.import_id,
                    "entity_type": item.entity.value,
                    "entity_uid": "*",
                    "field_name": item.field_name,
                    "status": item.status.value,
                    "note": (item.note or "")[:1000] or None,
                }
            )
        if self._nation_names is not None:
            for row in self._nation_name_quality_rows(state):
                counts[row["status"]] += 1
                rows.append(
                    {
                        "save_import_id": state.import_id,
                        "entity_type": EntityType.NATION.value,
                        **row,
                    }
                )
        if rows:
            session.execute(insert(FieldQuality), rows)
        if state.version is not None and ledger:
            if self._nation_names is not None:
                # nation.name is replaced by external-map evidence rows below
                # and is not part of the registry ledger for this import.
                ledger = [row for row in ledger if row.field_key != "nation.name"]
            write_import_verifications(
                session,
                save_import_id=state.import_id,
                game=state.version.game,
                build=state.version.build or "",
                build_number=state.version.build_number or 0,
                rows=ledger,
            )
        quality = QualitySummarySchema(
            verified=counts.get(FieldStatus.VERIFIED.value, 0),
            unconfirmed=counts.get(FieldStatus.UNCONFIRMED.value, 0),
            missing=counts.get(FieldStatus.MISSING.value, 0),
            not_applicable=counts.get(FieldStatus.NOT_APPLICABLE.value, 0),
        )
        return len(rows), quality

    def _nation_name_quality_rows(self, state: _ImportState) -> list[dict[str, Any]]:
        """Per-nation ``name`` evidence plus one aggregate row (external map).

        Shares the exact builder used by the desktop demo seed; only called when
        a name map is configured (bundled by default).
        """
        return nation_name_quality_rows(
            state.nations,
            self._nation_names,  # type: ignore[arg-type]
            nations_with_players=state.nations_with_players,
        )

    # -- phase: failure ----------------------------------------------------

    def _record_failure(self, state: _ImportState, message: str) -> None:
        """Write a failed import row in its own transaction.

        This deliberately swallows recording errors: the original import failure
        must remain the exception the caller sees.
        """
        version = state.version
        adapter = state.adapter
        try:
            with self._session_factory() as session:
                with session.begin():
                    existing = session.get(SaveImport, state.import_id)
                    if existing is not None and existing.status == ImportStatus.READY.value:
                        return
                    values: dict[str, Any] = {
                        "id": state.import_id,
                        "file_hash": state.file_hash,
                        "file_name": state.source_path.name[:255],
                        "file_size_bytes": state.file_size,
                        "game_version": version.game if version else "unknown",
                        "build": version.build if version else None,
                        "build_number": version.build_number if version else None,
                        "known_build": version.known_build if version else False,
                        "is_experimental": version.is_experimental if version else True,
                        "status": ImportStatus.FAILED.value,
                        "started_at": state.started_at,
                        "completed_at": utc_now(),
                        "error_message": message[: self.config.max_error_chars],
                        "fmsave_version": (
                            adapter.fmsave_version if adapter is not None else None
                        ),
                        "adapter_version": (
                            adapter.adapter_version if adapter is not None else None
                        ),
                        "game_date": version.game_date if version else None,
                        "db_version": version.db_version if version else None,
                        "counts_json": dict(ZERO_COUNTS),
                        "quality_json": dict(ZERO_QUALITY),
                        "timings_json": state.timings.model_dump(mode="json"),
                        "warnings_json": list(adapter.warnings) if adapter else [],
                        "peak_memory_bytes": (
                            state.memory.peak_traced_bytes
                            if state.memory is not None
                            else None
                        ),
                    }
                    statement = sqlite_insert(SaveImport).values(**values)
                    statement = statement.on_conflict_do_update(
                        index_elements=[SaveImport.id],
                        set_={
                            key: getattr(statement.excluded, key)
                            for key in values
                            if key != "id"
                        },
                    )
                    session.execute(statement)

                    if adapter is not None:
                        rows = [
                            {
                                "save_import_id": state.import_id,
                                "entity_type": item.entity.value,
                                "entity_uid": "*",
                                "field_name": item.field_name,
                                "status": item.status.value,
                                "note": (item.note or "")[:1000] or None,
                            }
                            for item in adapter.section_evidence()
                        ]
                        if rows:
                            session.execute(insert(FieldQuality), rows)
        except Exception:  # noqa: BLE001 - never mask the original failure
            logger.exception("could not record failed import %s", state.import_id)

    # -- helpers -----------------------------------------------------------

    def _require_adapter(self, state: _ImportState) -> FmSaveAdapter:
        if state.adapter is None:
            raise RuntimeError("adapter is not open")
        return state.adapter

    def _schema_from_row(self, row: SaveImport, *, duplicate: bool = False) -> SaveImportSchema:
        return SaveImportSchema(
            id=row.id,
            file_hash=row.file_hash,
            file_name=row.file_name,
            file_size_bytes=row.file_size_bytes,
            game_version=row.game_version,
            build=row.build,
            build_number=row.build_number,
            known_build=row.known_build,
            is_experimental=row.is_experimental,
            status=ImportStatus(row.status),
            started_at=row.started_at,
            completed_at=row.completed_at,
            error_message=row.error_message,
            fmsave_version=row.fmsave_version,
            adapter_version=row.adapter_version,
            game_date=row.game_date,
            db_version=row.db_version,
            counts=ImportCountsSchema(**(row.counts_json or {})),
            quality=QualitySummarySchema(**(row.quality_json or {})),
            timings=ImportTimingsSchema(**(row.timings_json or {})),
            peak_memory_bytes=row.peak_memory_bytes,
            warnings=list(row.warnings_json or []),
            duplicate=duplicate,
        )


def _snapshot_quality(player: PlayerSchema) -> FieldStatus:
    """Overall badge for one snapshot; field-level truth lives in field_quality."""
    quality = player.data_quality
    if (
        quality.identity_status is FieldStatus.MISSING
        or quality.positions_status is FieldStatus.MISSING
    ):
        return FieldStatus.MISSING
    if not quality.known_build:
        return FieldStatus.UNCONFIRMED
    if player.ability.status is FieldStatus.UNCONFIRMED:
        return FieldStatus.UNCONFIRMED
    if any(
        status in (FieldStatus.UNCONFIRMED, FieldStatus.MISSING)
        for status in (
            quality.identity_status,
            quality.attributes_status,
            quality.contract_status,
            quality.positions_status,
        )
    ):
        return FieldStatus.UNCONFIRMED
    return FieldStatus.VERIFIED


def hash_file(path: str | Path, *, chunk_size: int = 1 << 20) -> tuple[str, int]:
    """Return the SHA-256 and byte size of ``path`` without modifying it."""
    digest = hashlib.sha256()
    size = 0
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(chunk_size), b""):
            digest.update(chunk)
            size += len(chunk)
    return digest.hexdigest(), size


def copy_and_hash(
    source: str | Path, destination: str | Path, *, chunk_size: int = 1 << 20
) -> tuple[str, int]:
    """Copy ``source`` to a new ``destination`` while hashing it."""
    digest = hashlib.sha256()
    size = 0
    with Path(source).open("rb") as src, Path(destination).open("xb") as dst:
        for chunk in iter(lambda: src.read(chunk_size), b""):
            digest.update(chunk)
            dst.write(chunk)
            size += len(chunk)
        dst.flush()
    return digest.hexdigest(), size


def import_summary_dict(summary: SaveImportSchema) -> dict[str, Any]:
    """JSON-ready summary for the CLI."""
    return summary.model_dump(mode="json")
