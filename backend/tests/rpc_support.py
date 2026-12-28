"""Seeded-database helpers for RPC tests (no real save required)."""

from __future__ import annotations

import io
import json
from datetime import date, datetime
from pathlib import Path
from typing import Any

from pitchlens_backend.database import models  # noqa: F401  (register tables)
from pitchlens_backend.database.base import Base
from pitchlens_backend.database.models import (
    Club,
    FieldQuality,
    Nation,
    Player,
    SaveImport,
    SavePlayerSnapshot,
)
from pitchlens_backend.database.session import (
    create_db_engine,
    create_session_factory,
    sqlite_url_for_path,
)
from pitchlens_backend.rpc import handlers
from pitchlens_backend.rpc.context import ApplicationContext
from pitchlens_backend.rpc.server import RpcServer
from pitchlens_backend.schemas.player import (
    ATTRIBUTE_NAMES,
    POSITION_CODES,
    grouped_attribute_mapping,
)

IMPORT_ID = "imp-seed-0001"
NOW = datetime(2026, 1, 1, 12, 0, 0)

NATIONS = {10: 500001, 11: 500002}
CLUBS = {9001: "Alpha FC", 9002: "Beta United", 9003: "Gamma City"}

# (player_uid, name, age, nation_id, club_uid, position, group, ca, pa, base)
PLAYERS: list[tuple[int, str, int, int, int, str, str, int, int, int]] = [
    (1001, "Aaron Anchor", 24, 10, 9001, "DC", "defender", 140, 160, 14),
    (1002, "Bruno Bolt", 19, 11, 9002, "STC", "attacker", 110, 190, 10),
    (1003, "Carlos Calm", 31, 10, 9003, "MC", "midfielder", 160, 160, 16),
    (1004, "Diego Dash", 27, 11, 9001, "AMR", "attacker", 150, 155, 13),
    (1005, "Emil Echo", 22, 10, 9002, "GK", "goalkeeper", 95, 130, 8),
    (1006, "Felix Frost", 35, 11, 9003, "DL", "defender", 120, 120, 11),
]


def attributes_for(base: int) -> dict[str, int | None]:
    return {
        name: max(0, min(20, base + (index % 7) - 3))
        for index, name in enumerate(ATTRIBUTE_NAMES)
    }


def positions_for(position: str, group: str) -> dict[str, Any]:
    ratings = {
        code: (20 if code == position else 15 - (index % 6))
        for index, code in enumerate(POSITION_CODES)
    }
    return {
        "natural": [position],
        "accomplished": ["MC"] if position != "MC" else ["AMC"],
        "primary_position": position,
        "group": group,
        "ratings": ratings,
    }


def contract_for(uid: int) -> dict[str, Any] | None:
    if uid == 1005:  # career ending: contract omitted entirely
        return None
    if uid == 1004:
        # Real-save shape: coded values are objects and the transfer-value
        # sentinel state is persisted alongside a null value.
        return {
            "wage": 10_004,
            "value": None,
            "value_state": "placeholder",
            "start": "2024-07-01",
            "expiry": "2027-06-30",
            "squad_status": {"label": "star_player", "raw": 1},
            "kind": {"label": "full_time", "raw": 1},
            "on_loan": False,
        }
    return {
        "wage": 10_000 + uid,
        "value": 500_000 + uid * 10,
        "start": "2024-07-01",
        "expiry": "2027-06-30",
        "squad_status": "First Team",
        "kind": "permanent",
        "on_loan": False,
    }


def seed_dataset(
    session_factory: Any, *, named_nations: bool = False
) -> None:
    """Insert one ready import, 6 players and their field evidence."""
    # The import row is committed first: the remaining rows reference it and
    # the ORM unit of work does not guarantee cross-table insert ordering for
    # tables without relationship() definitions.
    with session_factory() as session, session.begin():
        session.add(
            SaveImport(
                id=IMPORT_ID,
                file_hash="0" * 64,
                file_name="seed.fm",
                file_size_bytes=1024,
                game_version="FM26",
                build="27.1.1+2511875",
                build_number=2511875,
                known_build=False,
                is_experimental=True,
                status="ready",
                started_at=NOW,
                completed_at=NOW,
                fmsave_version="0.17.0",
                adapter_version="2a.1",
                game_date=None,
                db_version=None,
                counts_json={
                    "players": len(PLAYERS),
                    "clubs": len(CLUBS),
                    "nations": len(NATIONS),
                    "snapshots": len(PLAYERS),
                    "field_quality_rows": 0,
                },
                quality_json={
                    "verified": 52,
                    "unconfirmed": 2,
                    "missing": 0,
                    "not_applicable": 0,
                },
                timings_json={
                    "copy_ms": 1,
                    "detect_ms": 1,
                    "nations_ms": 1,
                    "clubs_ms": 1,
                    "players_ms": 1,
                    "finalize_ms": 1,
                    "total_ms": 6,
                },
                warnings_json=[],
                peak_memory_bytes=None,
            )
        )
    with session_factory() as session, session.begin():
        for nation_id, database_id in NATIONS.items():
            session.add(
                Nation(
                    nation_id=nation_id,
                    database_id=database_id,
                    name=("England" if nation_id == 10 else "Brazil")
                    if named_nations
                    else None,
                    last_seen_import_id=IMPORT_ID,
                    updated_at=NOW,
                )
            )
        for club_uid, name in CLUBS.items():
            session.add(
                Club(
                    club_uid=club_uid,
                    unique_id=club_uid + 100,
                    name=name,
                    short_name=name.split()[0],
                    nation_id=10,
                    last_seen_import_id=IMPORT_ID,
                    updated_at=NOW,
                )
            )
    with session_factory() as session, session.begin():
        for uid, name, *_rest in PLAYERS:
            session.add(
                Player(
                    player_uid=uid,
                    unique_id=uid + 5000,
                    name=name,
                    first_seen_import_id=IMPORT_ID,
                    last_seen_import_id=IMPORT_ID,
                    created_at=NOW,
                    updated_at=NOW,
                )
            )
    with session_factory() as session, session.begin():
        for uid, name, age, nation_id, club_uid, position, group, ca, pa, base in PLAYERS:
            attributes = attributes_for(base)
            if uid == 1006:  # exercise a genuinely missing attribute
                attributes["finishing"] = None
            positions = positions_for(position, group)
            contract = contract_for(uid)
            session.add(
                SavePlayerSnapshot(
                    save_import_id=IMPORT_ID,
                    player_uid=uid,
                    name=name,
                    age=age,
                    nation_id=nation_id,
                    club_uid=club_uid,
                    club_name=CLUBS[club_uid],
                    primary_position=position,
                    position_group=group,
                    positions_json=positions,
                    ca=ca,
                    pa=pa,
                    attributes_json=grouped_attribute_mapping(attributes),
                    contract_json=contract,
                    contract_end_date=(
                        date.fromisoformat(contract["expiry"])
                        if contract is not None and contract.get("expiry")
                        else None
                    ),
                    quality_status="unconfirmed",
                    pace=attributes.get("pace"),
                    passing=attributes.get("passing"),
                    finishing=attributes.get("finishing"),
                    tackling=attributes.get("tackling"),
                    vision=attributes.get("vision"),
                    work_rate=attributes.get("work_rate"),
                    created_at=NOW,
                )
            )

    with session_factory() as session, session.begin():
        # Aggregate player evidence: 52 attributes verified, CA/PA unconfirmed.
        for attribute in ATTRIBUTE_NAMES:
            session.add(
                FieldQuality(
                    save_import_id=IMPORT_ID,
                    entity_type="player",
                    entity_uid="*",
                    field_name=f"attributes.{attribute}",
                    status="verified",
                    note="adapter: players",
                )
            )
        for field_name, note in (
            ("ability.current", "not field-level verified by fmsave"),
            ("ability.potential", "not field-level verified by fmsave"),
        ):
            session.add(
                FieldQuality(
                    save_import_id=IMPORT_ID,
                    entity_type="player",
                    entity_uid="*",
                    field_name=field_name,
                    status="unconfirmed",
                    note=note,
                )
            )
        session.add(
            FieldQuality(
                save_import_id=IMPORT_ID,
                entity_type="player",
                entity_uid="*",
                field_name="positions",
                status="verified",
                note="adapter: players",
            )
        )
        for field_name, status in (
            ("contract.end", "verified"),
            ("contract.squad_status", "verified"),
            ("contract.kind", "verified"),
            ("contract.on_loan", "verified"),
            ("contract.wage", "unconfirmed"),
            ("contract.value", "unconfirmed"),
            ("contract.start", "unconfirmed"),
        ):
            session.add(
                FieldQuality(
                    save_import_id=IMPORT_ID,
                    entity_type="player",
                    entity_uid="*",
                    field_name=field_name,
                    status=status,
                    note="fixture evidence",
                )
            )
        if named_nations:
            for nation_id, database_id in NATIONS.items():
                session.add(
                    FieldQuality(
                        save_import_id=IMPORT_ID,
                        entity_type="nation",
                        entity_uid=str(nation_id),
                        field_name="name",
                        status="verified",
                        note="source: external_map",
                    )
                )
            session.add(
                FieldQuality(
                    save_import_id=IMPORT_ID,
                    entity_type="nation",
                    entity_uid="*",
                    field_name="name",
                    status="verified",
                    note="source: external_map (2/2 resolved)",
                )
            )
        else:
            session.add(
                FieldQuality(
                    save_import_id=IMPORT_ID,
                    entity_type="nation",
                    entity_uid="*",
                    field_name="name",
                    status="missing",
                    note="fmsave cannot decode nation.name",
                )
            )


def make_app(
    tmp_path: Path, *, named_nations: bool = False, seed: bool = True
) -> ApplicationContext:
    """Create a temp SQLite database plus an ApplicationContext for it."""
    database = tmp_path / "rpc.db"
    engine = create_db_engine(sqlite_url_for_path(database))
    Base.metadata.create_all(engine)
    factory = create_session_factory(engine)
    if seed:
        seed_dataset(factory, named_nations=named_nations)
    engine.dispose()
    return ApplicationContext.create(
        database, export_dir=tmp_path / "exports", migrate=False
    )


def dispatch(app: ApplicationContext, method: str, params: dict | None = None) -> dict:
    """Invoke a handler directly, validating params exactly like the server."""
    entry = handlers.get_method(method)
    if entry is None:  # pragma: no cover - guarded by tests
        raise AssertionError(f"unknown method: {method}")
    model, handler = entry
    return handler(
        app, model.model_validate(params or {}), progress=None, cancel_check=None
    )


def run_rpc(
    app: ApplicationContext, requests: list[dict], *, workers: int = 2
) -> list[dict]:
    """Feed NDJSON requests through a real RpcServer and return messages."""
    stdin = io.StringIO("\n".join(json.dumps(item) for item in requests) + "\n")
    stdout = io.StringIO()
    RpcServer(app, stdin=stdin, stdout=stdout, max_workers=workers).serve_forever()
    return [
        json.loads(line)
        for line in stdout.getvalue().splitlines()
        if line.strip()
    ]
