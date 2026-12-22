"""Application context shared by every RPC handler."""

from __future__ import annotations

import threading
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import Engine

from ..database.migrate import upgrade_database
from ..database.session import (
    create_db_engine,
    create_session_factory,
    sqlite_url_for_path,
)
from ..repositories import (
    ClubRepository,
    ComparisonPresetRepository,
    PlayerRepository,
    SaveRepository,
    ShortlistRepository,
)


@dataclass
class ApplicationContext:
    """Long-lived backend state owned by one RPC server process."""

    db_path: Path
    engine: Engine
    session_factory: object
    export_dir: Path
    write_lock: threading.RLock

    def __post_init__(self) -> None:
        self.saves = SaveRepository(self.session_factory, self.write_lock)  # type: ignore[arg-type]
        self.players = PlayerRepository(self.session_factory, self.write_lock)  # type: ignore[arg-type]
        self.shortlists = ShortlistRepository(self.session_factory, self.write_lock)  # type: ignore[arg-type]
        self.presets = ComparisonPresetRepository(self.session_factory, self.write_lock)  # type: ignore[arg-type]
        self.clubs = ClubRepository(self.session_factory, self.write_lock)  # type: ignore[arg-type]

    @classmethod
    def create(
        cls,
        db_path: str | Path,
        *,
        export_dir: str | Path | None = None,
        migrate: bool = True,
    ) -> "ApplicationContext":
        resolved = (
            upgrade_database(db_path)
            if migrate
            else Path(db_path).expanduser().resolve()
        )
        engine = create_db_engine(sqlite_url_for_path(resolved))
        target_export_dir = (
            Path(export_dir).expanduser().resolve()
            if export_dir is not None
            else resolved.parent / "exports"
        )
        target_export_dir.mkdir(parents=True, exist_ok=True)
        return cls(
            db_path=resolved,
            engine=engine,
            session_factory=create_session_factory(engine),
            export_dir=target_export_dir,
            write_lock=threading.RLock(),
        )

    def close(self) -> None:
        self.engine.dispose()


__all__ = ["ApplicationContext"]
