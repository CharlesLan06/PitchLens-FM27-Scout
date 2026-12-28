"""Create a small synthetic PitchLens database for desktop UI/e2e tests.

This is *demo data*, never a substitute for a real save.  It creates two ready
imports so the import switcher, experimental banner, filters and pagination can
be exercised without the 118 MB real save:

* ``demo-experimental.fm`` -- 60 players, unknown build, CA/PA unconfirmed
* ``demo-known.fm``        --  5 players, FM 27.1.1 build, CA/PA verified

Run with the backend virtualenv:

    backend/.venv/Scripts/python.exe apps/desktop/scripts/seed_demo_db.py
"""

from __future__ import annotations

import argparse
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = REPO_ROOT / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from pitchlens_backend.database.migrate import upgrade_database  # noqa: E402
from pitchlens_backend.database.models import (  # noqa: E402
    Club,
    FieldQuality,
    Nation,
    Player,
    SaveImport,
    SavePlayerSnapshot,
)
from pitchlens_backend.database.session import (  # noqa: E402
    create_db_engine,
    create_session_factory,
    sqlite_url_for_path,
)
from pitchlens_backend.schemas.player import (  # noqa: E402
    ATTRIBUTE_NAMES,
    grouped_attribute_mapping,
)
from pitchlens_backend.services.nation_mapping import (  # noqa: E402
    nation_name_quality_rows,
)
from pitchlens_backend.services.nation_name_resolver import (  # noqa: E402
    NationNameResolver,
)

NOW = datetime(2026, 12, 1, 12, 0, 0)
KNOWN_IMPORT = "demo-known-import"
EXPERIMENTAL_IMPORT = "demo-experimental-import"
DEMO_NATION_MAP = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "demo_nation_map.csv"

# nation_id -> FM database id.  Names are resolved through the same bundled-map
# code path as a real import; 999 deliberately has no database id.
NATIONS: dict[int, int] = {
    1: 500001,
    2: 500002,
    3: 500003,
    4: 500004,
    5: 500005,
    6: 500006,
    7: 500007,
    8: 500008,
    9: 500009,
    10: 500010,
    11: 500011,
    12: 500012,
    999: 500999,
}

CLUBS: dict[int, str] = {
    9001: "Northbridge United",
    9002: "Riverside Athletic",
    9003: "Kingsport City",
    9004: "Vale Rangers",
    9005: "Harbour Town",
    9006: "Ashford FC",
    9007: "Westgate Rovers",
    9008: "Stonefield Albion",
}

FIRST_NAMES = (
    "Aaron", "Bruno", "Carlos", "Diego", "Emil", "Felix", "Gabriel", "Hugo",
    "Ivan", "Jonas", "Kai", "Liam", "Marco", "Nico", "Oscar", "Pablo",
    "Quinn", "Rafael", "Samuel", "Tomas", "Ugo", "Victor", "William", "Xavi",
    "Yusuf", "Zane", "Adrian", "Bastian", "Cesar", "Dario",
)
LAST_NAMES = (
    "Anchor", "Bolt", "Calm", "Dash", "Echo", "Frost", "Grove", "Hale",
    "Ibarra", "Jensen", "Keller", "Lopez", "Meyer", "Novak", "Ortega",
    "Pires", "Quintero", "Rossi", "Silva", "Torres", "Ueda", "Vidal",
    "Weber", "Xu", "Yilmaz", "Zoff", "Almeida", "Bauer", "Costa", "Dumas",
)


def positions_for(position: str, group: str, rating: int) -> dict[str, Any]:
    codes = (
        "GK", "SW", "DL", "DC", "DR", "DM", "ML", "MC", "MR",
        "AML", "AMC", "AMR", "STC", "WBL", "WBR",
    )
    ratings = {code: max(1, min(20, rating - (index % 7))) for index, code in enumerate(codes)}
    ratings[position] = min(20, rating + 3)
    return {
        "natural": [position],
        "accomplished": ["MC"] if position != "MC" else ["AMC"],
        "primary_position": position,
        "group": group,
        "ratings": ratings,
    }


def attributes_for(base: int, *, missing: str | None = None) -> dict[str, int | None]:
    attributes = {
        name: max(1, min(20, base + (index % 7) - 3))
        for index, name in enumerate(ATTRIBUTE_NAMES)
    }
    if missing:
        attributes[missing] = None
    return attributes


def contract_for(uid: int, *, missing: bool = False) -> dict[str, Any] | None:
    if missing:
        return None
    if uid == 900002:
        # Mirrors a real-save contract: coded values are objects and the
        # 300,000,000 sentinel means the player is not for sale.
        return {
            "wage": 8_000 + uid % 1000,
            "value": None,
            "value_state": "placeholder",
            "start": "2025-07-01",
            "end": "2028-06-30",
            "squad_status": {"label": "star_player", "raw": 1},
            "kind": {"label": "full_time", "raw": 1},
            "on_loan": False,
        }
    return {
        "wage": 8_000 + uid % 1000,
        "value": 250_000 + uid * 100,
        "start": "2025-07-01",
        "end": "2028-06-30",
        "squad_status": "First Team",
        "kind": "permanent",
        "on_loan": False,
    }


def quality_rows(
    import_id: str,
    *,
    verified_ability: bool,
    resolver: NationNameResolver,
    players: list[dict[str, Any]],
) -> tuple[list[FieldQuality], dict[str, int]]:
    rows: list[FieldQuality] = []

    def add(entity_type: str, entity_uid: str, field: str, status: str, note: str | None = None) -> None:
        rows.append(
            FieldQuality(
                save_import_id=import_id,
                entity_type=entity_type,
                entity_uid=entity_uid,
                field_name=field,
                status=status,
                note=note,
            )
        )

    # Player aggregate rows mirror Task 2A's 70-row player registry: 52
    # attributes, ability, positions, contract and identity fields.
    for attribute in ATTRIBUTE_NAMES:
        add("player", "*", f"attributes.{attribute}", "verified")
    add("player", "*", "ability.current", "verified" if verified_ability else "unconfirmed")
    add("player", "*", "ability.potential", "verified" if verified_ability else "unconfirmed")
    add("player", "*", "ability.potential_range_code", "not_applicable")
    add("player", "*", "positions", "verified")
    add("player", "*", "contract.value", "unconfirmed")
    add("player", "*", "contract.wage", "unconfirmed")
    add("player", "*", "contract.start", "unconfirmed")
    add("player", "*", "contract.end", "verified")
    add("player", "*", "contract.kind", "verified")
    add("player", "*", "contract.on_loan", "verified")
    add("player", "*", "contract.squad_status", "verified")
    for field in ("age", "club_name", "club_uid", "name", "nation_id", "uid", "unique_id"):
        add("player", "*", field, "unconfirmed")

    # Per-entity rows exercise attribute-level status in the UI: the experimental
    # import keeps most attributes verified but marks two of them unconfirmed for
    # one player, so the comparison heatmap can show its "unconfirmed" marking.
    if not verified_ability and players:
        sample_uid = str(players[0]["uid"])
        for attribute in ("finishing", "passing"):
            add(
                "player",
                sample_uid,
                f"attributes.{attribute}",
                "unconfirmed",
                "demo fixture: attribute-level unconfirmed status",
            )

    # Club registry rows: 13, matching the Task 2A real dataset shape.
    club_verified = {"reputation", "last_league_position"}
    for field in (
        "club_uid",
        "unique_id",
        "name",
        "short_name",
        "nation_id",
        "fa_nation_id",
        "city_id",
        "reputation",
        "last_league_position",
        "parent_club_uid",
        "parent_club_name",
        "teams",
        "gender",
    ):
        add("club", "*", field, "verified" if field in club_verified else "unconfirmed")

    # Nation aggregate rows.  The name aggregate is supplied by the shared
    # mapping helper, so replace the adapter's aggregate row exactly once.
    add("nation", "*", "nation_id", "unconfirmed")
    add("nation", "*", "database_id", "unconfirmed")
    for row in nation_name_quality_rows(
        list(NATIONS.items()),
        resolver,
        nations_with_players={player["nation_id"] for player in players},
    ):
        rows.append(
            FieldQuality(
                save_import_id=import_id,
                entity_type="nation",
                entity_uid=row["entity_uid"],
                field_name=row["field_name"],
                status=row["status"],
                note=row.get("note"),
            )
        )

    counts = {"verified": 0, "unconfirmed": 0, "missing": 0, "not_applicable": 0}
    for row in rows:
        counts[row.status] += 1
    return rows, counts


def insert_import(
    session_factory: Any,
    *,
    import_id: str,
    file_name: str,
    build: str,
    build_number: int,
    known_build: bool,
    started_at: datetime,
    players: list[dict[str, Any]],
    resolver: NationNameResolver,
) -> None:
    is_experimental = not known_build
    rows, quality = quality_rows(
        import_id,
        verified_ability=known_build,
        resolver=resolver,
        players=players,
    )
    timings = {
        "copy_ms": 180,
        "detect_ms": 90,
        "nations_ms": 120,
        "clubs_ms": 210,
        "players_ms": 2400,
        "finalize_ms": 160,
        "total_ms": 3160,
    }
    with session_factory() as session, session.begin():
        session.add(
            SaveImport(
                id=import_id,
                file_hash=("a" if known_build else "b") * 64,
                file_name=file_name,
                file_size_bytes=1_048_576 if known_build else 4_194_304,
                game_version="FM27",
                build=build,
                build_number=build_number,
                known_build=known_build,
                is_experimental=is_experimental,
                status="ready",
                started_at=started_at,
                completed_at=started_at + timedelta(seconds=timings["total_ms"] // 1000 + 2),
                fmsave_version="0.17.0",
                adapter_version="2b.0",
                game_date=date(2026, 8, 15),
                db_version="1",
                counts_json={
                    "players": len(players),
                    "clubs": len(CLUBS),
                    "nations": len(NATIONS),
                    "snapshots": len(players),
                    "field_quality_rows": len(rows),
                },
                quality_json=quality,
                timings_json=timings,
                warnings_json=[] if known_build else ["该存档 build 尚未经过 fmsave 验证。"],
                peak_memory_bytes=64 * 1024 * 1024,
            )
        )

    with session_factory() as session, session.begin():
        for nation_id, database_id in NATIONS.items():
            session.merge(
                Nation(
                    nation_id=nation_id,
                    database_id=database_id,
                    name=resolver.resolve(database_id),
                    last_seen_import_id=import_id,
                    updated_at=started_at,
                )
            )
        for club_uid, name in CLUBS.items():
            session.merge(
                Club(
                    club_uid=club_uid,
                    unique_id=club_uid + 100,
                    name=name,
                    short_name=name.split()[0],
                    nation_id=1,
                    last_seen_import_id=import_id,
                    updated_at=started_at,
                )
            )

    with session_factory() as session, session.begin():
        for player in players:
            session.add(
                Player(
                    player_uid=player["uid"],
                    unique_id=player["uid"] + 500_000,
                    name=player["name"],
                    first_seen_import_id=import_id,
                    last_seen_import_id=import_id,
                    created_at=started_at,
                    updated_at=started_at,
                )
            )

    with session_factory() as session, session.begin():
        for player in players:
            attributes = player["attributes"]
            session.add(
                SavePlayerSnapshot(
                    save_import_id=import_id,
                    player_uid=player["uid"],
                    name=player["name"],
                    age=player["age"],
                    nation_id=player["nation_id"],
                    club_uid=player["club_uid"],
                    club_name=CLUBS[player["club_uid"]],
                    primary_position=player["position"],
                    position_group=player["group"],
                    positions_json=positions_for(player["position"], player["group"], player["rating"]),
                    ca=player["ca"],
                    pa=player["pa"],
                    attributes_json=grouped_attribute_mapping(attributes),
                    contract_json=contract_for(player["uid"], missing=player.get("no_contract", False)),
                    quality_status="unconfirmed",
                    pace=attributes.get("pace"),
                    passing=attributes.get("passing"),
                    finishing=attributes.get("finishing"),
                    tackling=attributes.get("tackling"),
                    vision=attributes.get("vision"),
                    work_rate=attributes.get("work_rate"),
                    created_at=started_at,
                )
            )

    with session_factory() as session, session.begin():
        for row in rows:
            session.add(row)


def make_known_players() -> list[dict[str, Any]]:
    specs = [
        ("Demo Anchor", 26, 1, 9001, "DC", "defender", 158, 170, 15, None),
        ("Demo Striker", 22, 2, 9002, "STC", "attacker", 151, 184, 14, None),
        # Deliberately at the 200 maximum to exercise CA/PA range handling.
        ("Demo Playmaker", 29, 3, 9003, "MC", "midfielder", 200, 200, 16, None),
        ("Demo Winger", 20, 999, 9004, "AMR", "attacker", 128, 175, 12, None),
        ("Demo Prospect", 18, 7, 9005, "DL", "defender", 96, 161, 9, "finishing"),
    ]
    players = []
    for index, (name, age, nation, club, position, group, ca, pa, rating, missing) in enumerate(specs):
        players.append(
            {
                "uid": 900_001 + index,
                "name": name,
                "age": age,
                "nation_id": nation,
                "club_uid": club,
                "position": position,
                "group": group,
                "ca": ca,
                "pa": pa,
                "rating": rating,
                "attributes": attributes_for(rating + 2, missing=missing),
                "no_contract": index == 4,
            }
        )
    return players


def make_experimental_players() -> list[dict[str, Any]]:
    positions = (
        ("GK", "goalkeeper"), ("DC", "defender"), ("DL", "defender"),
        ("DR", "defender"), ("DM", "midfielder"), ("MC", "midfielder"),
        ("ML", "midfielder"), ("MR", "midfielder"), ("AMC", "attacker"),
        ("AML", "attacker"), ("AMR", "attacker"), ("STC", "attacker"),
    )
    players = []
    for index in range(60):
        position, group = positions[index % len(positions)]
        first = FIRST_NAMES[index % len(FIRST_NAMES)]
        last = LAST_NAMES[(index * 7) % len(LAST_NAMES)]
        base = 7 + (index % 9)
        age = 16 + (index * 3) % 20
        # Two deliberately unnamed-nation players exercise the #<id> fallback.
        nation_id = 999 if index in (7, 23) else 1 + (index % 12)
        players.append(
            {
                "uid": 800_001 + index,
                "name": f"{first} {last}",
                "age": age,
                "nation_id": nation_id,
                "club_uid": 9001 + (index % len(CLUBS)),
                "position": position,
                "group": group,
                "ca": 55 + (index * 13) % 120,
                "pa": 80 + (index * 17) % 120,
                "rating": base,
                "attributes": attributes_for(base),
                "no_contract": index % 11 == 0,
            }
        )
    return players


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--db",
        default=str(REPO_ROOT / "backend" / "var" / "demo-desktop.db"),
        help="SQLite database to create (overwritten)",
    )
    args = parser.parse_args()
    db_path = Path(args.db).resolve()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    for suffix in ("", "-wal", "-shm"):
        candidate = Path(f"{db_path}{suffix}")
        if candidate.exists():
            candidate.unlink()

    engine = create_db_engine(sqlite_url_for_path(db_path))
    upgrade_database(db_path)
    factory = create_session_factory(engine)

    # The demo map is only a fixture for synthetic nation database ids.  Both
    # demo imports resolve names through the same NationNameResolver + quality
    # helper used by the real import service.
    resolver = NationNameResolver.from_csv(DEMO_NATION_MAP)
    if not resolver:
        raise SystemExit(f"demo nation map is empty: {DEMO_NATION_MAP}")

    insert_import(
        factory,
        import_id=EXPERIMENTAL_IMPORT,
        file_name="demo-experimental.fm",
        build="27.2.0+2600000",
        build_number=2600000,
        known_build=False,
        started_at=NOW,
        players=make_experimental_players(),
        resolver=resolver,
    )
    insert_import(
        factory,
        import_id=KNOWN_IMPORT,
        file_name="demo-known.fm",
        build="27.1.1+2511875",
        build_number=2511875,
        known_build=True,
        started_at=NOW + timedelta(seconds=60),
        players=make_known_players(),
        resolver=resolver,
    )
    engine.dispose()
    print(f"[seed] demo database ready: {db_path}")
    print(f"[seed] imports: {EXPERIMENTAL_IMPORT} (60 players), {KNOWN_IMPORT} (5 players)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
