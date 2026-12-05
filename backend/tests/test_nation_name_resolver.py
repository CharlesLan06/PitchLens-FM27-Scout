"""External nation-name map: parsing and import-time field evidence."""

from __future__ import annotations

import csv
from pathlib import Path

import pytest
from sqlalchemy import text

from pitchlens_backend.database.base import Base
from pitchlens_backend.database.session import (
    create_db_engine,
    create_session_factory,
    sqlite_url_for_path,
)
from pitchlens_backend.parser.fmsave_adapter import FmSaveAdapter
from pitchlens_backend.services.import_service import ImportConfig, ImportService
from pitchlens_backend.services.nation_name_resolver import NationNameResolver


def _write_csv(path: Path, rows: list[tuple[object, object]]) -> Path:
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["nation_database_id", "name"])
        writer.writerows(rows)
    return path


def test_csv_parsing(tmp_path: Path) -> None:
    path = _write_csv(tmp_path / "map.csv", [(5, "England"), (6, "Brazil"), (7, "")])
    resolver = NationNameResolver.from_csv(path)
    assert len(resolver) == 2
    assert resolver.resolve(5) == "England"
    assert resolver.resolve(6) == "Brazil"
    assert resolver.resolve(7) is None
    assert resolver.resolve(None) is None
    assert resolver.resolve(999) is None


def test_duplicate_database_id_rejected(tmp_path: Path) -> None:
    path = _write_csv(tmp_path / "dup.csv", [(5, "England"), (5, "Scotland")])
    with pytest.raises(ValueError, match="duplicate"):
        NationNameResolver.from_csv(path)


def test_missing_columns_rejected(tmp_path: Path) -> None:
    path = tmp_path / "bad.csv"
    path.write_text("id,name\n5,England\n", encoding="utf-8")
    with pytest.raises(ValueError):
        NationNameResolver.from_csv(path)


def test_invalid_database_id_rejected(tmp_path: Path) -> None:
    path = _write_csv(tmp_path / "neg.csv", [(-1, "Nowhere")])
    with pytest.raises(ValueError):
        NationNameResolver.from_csv(path)


def test_empty_resolver() -> None:
    resolver = NationNameResolver.empty()
    assert len(resolver) == 0
    assert not resolver
    assert resolver.resolve(5) is None


def _import(engine, save: Path, **kwargs):
    factory = create_session_factory(engine)
    service = ImportService(factory, config=ImportConfig(chunk_size=500), **kwargs)
    return service.import_save(save)


def test_import_writes_external_map_evidence(engine, synthetic_save, tmp_path: Path) -> None:
    _import(engine, synthetic_save)
    with engine.connect() as connection:
        nations = connection.execute(
            text("SELECT nation_id, database_id FROM nations ORDER BY nation_id")
        ).all()
    assert nations, "synthetic save must contain nations"
    target = nations[0]

    mapping = _write_csv(
        tmp_path / "map.csv", [(target.database_id, "Testland")]
    )
    resolver = NationNameResolver.from_csv(mapping)

    other_engine = create_db_engine(sqlite_url_for_path(tmp_path / "mapped.db"))
    Base.metadata.create_all(other_engine)
    try:
        mapped_schema = _import(other_engine, synthetic_save, nation_names=resolver)
        with other_engine.connect() as connection:
            names = dict(
                connection.execute(text("SELECT nation_id, name FROM nations")).all()
            )
            player_nations = set(
                connection.execute(
                    text(
                        "SELECT DISTINCT nation_id FROM save_player_snapshots "
                        "WHERE save_import_id = :import_id AND nation_id IS NOT NULL"
                    ),
                    {"import_id": mapped_schema.id},
                ).scalars()
            )
            quality = connection.execute(
                text(
                    "SELECT entity_uid, field_name, status, note FROM field_quality "
                    "WHERE entity_type = 'nation'"
                )
            ).all()
    finally:
        other_engine.dispose()

    assert names[target.nation_id] == "Testland"
    by_uid = {row.entity_uid: row for row in quality if row.field_name == "name"}
    assert by_uid[str(target.nation_id)].status == "verified"
    assert by_uid[str(target.nation_id)].note == "source: external_map"
    assert "*" in by_uid
    assert by_uid["*"].note.startswith("source: external_map")

    unmapped = [
        row
        for uid, row in by_uid.items()
        if uid not in ("*", str(target.nation_id))
    ]
    assert unmapped, "the synthetic save must contain unmapped nations"
    for row in unmapped:
        if int(row.entity_uid) in player_nations:
            # A player references this nation, so the missing name is a real gap.
            assert row.status == "unconfirmed"
            assert row.note == "source: external_map, missing in map"
        else:
            # No players reference it: a historical entry, not a data gap.
            assert row.status == "not_applicable"
            assert "historical/deprecated entry" in (row.note or "")


def test_missing_bundled_resource_degrades_to_unconfirmed(
    engine, synthetic_save, monkeypatch
) -> None:
    import pitchlens_backend.services.import_service as import_service_module

    monkeypatch.setattr(
        import_service_module,
        "load_default_nation_resolver",
        lambda: NationNameResolver.empty(source="bundled_missing"),
    )
    schema = _import(engine, synthetic_save)
    with engine.connect() as connection:
        rows = connection.execute(
            text(
                "SELECT entity_uid, status, note FROM field_quality "
                "WHERE entity_type = 'nation' AND field_name = 'name'"
            )
        ).all()
    assert schema.counts.nations > 0
    assert len(rows) == schema.counts.nations + 1  # per-nation + aggregate
    aggregate = [row for row in rows if row.entity_uid == "*"]
    assert len(aggregate) == 1
    assert aggregate[0].status == "unconfirmed"
    assert "0/" in (aggregate[0].note or "")
    per_nation_rows = [row for row in rows if row.entity_uid != "*"]
    assert any("missing in map" in (row.note or "") for row in per_nation_rows)
    assert all(row.status in {"unconfirmed", "not_applicable"} for row in per_nation_rows)


def test_default_bundled_map_loads() -> None:
    from pitchlens_backend.services.nation_name_resolver import (
        default_nation_map_path,
        load_default_nation_resolver,
    )

    path = default_nation_map_path()
    assert path is not None and path.is_file()
    resolver = load_default_nation_resolver()
    assert len(resolver) == 229
    assert resolver.resolve(765) == "England"
    assert resolver.source == "bundled"


def test_default_map_prefers_packaged_meipass(tmp_path: Path, monkeypatch) -> None:
    import sys

    from pitchlens_backend.services.nation_name_resolver import (
        default_nation_map_path,
        load_default_nation_resolver,
    )

    bundled = tmp_path / "pitchlens_backend" / "resources" / "nation_name_map.csv"
    bundled.parent.mkdir(parents=True)
    _write_csv(bundled, [(500001, "Packagedland")])
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path), raising=False)
    assert default_nation_map_path() == bundled
    resolver = load_default_nation_resolver()
    assert resolver.resolve(500001) == "Packagedland"


def test_missing_default_map_returns_empty_resolver(tmp_path: Path, monkeypatch) -> None:
    import pitchlens_backend.services.nation_name_resolver as resolver_module

    monkeypatch.setattr(resolver_module, "default_nation_map_path", lambda: None)
    resolver = resolver_module.load_default_nation_resolver()
    assert len(resolver) == 0
    assert resolver.source == "bundled_missing"


def test_import_defaults_to_bundled_map(engine, real_save) -> None:
    """Real IDs imported without an explicit --nation-map resolve 229/251.

    Players are capped at 100 for speed, so only the nations referenced by those
    players count as applicable; every other unmapped nation is a historical
    entry (not_applicable), never a fake missing value.
    """
    class _CappedAdapter:
        def __init__(self, inner: FmSaveAdapter, limit: int) -> None:
            self._inner = inner
            self._limit = limit

        def __getattr__(self, name: str):
            return getattr(self._inner, name)

        def iter_players(self):
            for index, row in enumerate(self._inner.iter_players()):
                if index >= self._limit:
                    break
                yield row

    schema = _import(
        engine,
        real_save,
        adapter_factory=lambda path: _CappedAdapter(FmSaveAdapter.open(path), 100),
    )
    with engine.connect() as connection:
        named = connection.execute(
            text("SELECT COUNT(*) FROM nations WHERE name IS NOT NULL")
        ).scalar_one()
        per_nation = connection.execute(
            text(
                "SELECT COUNT(*) FROM field_quality "
                "WHERE entity_type = 'nation' AND field_name = 'name' "
                "AND entity_uid != '*'"
            )
        ).scalar_one()
        aggregate = connection.execute(
            text(
                "SELECT entity_uid, status, note FROM field_quality "
                "WHERE entity_type = 'nation' AND entity_uid = '*' "
                "AND note LIKE 'source: external_map%'"
            )
        ).all()
        aggregate_total = connection.execute(
            text(
                "SELECT COUNT(*) FROM field_quality "
                "WHERE entity_type = 'nation' AND entity_uid = '*'"
            )
        ).scalar_one()
        gaps = connection.execute(
            text(
                "SELECT q.entity_uid, q.status FROM field_quality q "
                "WHERE q.entity_type = 'nation' AND q.field_name = 'name' "
                "AND q.entity_uid != '*' AND q.status = 'unconfirmed'"
            )
        ).all()
        player_nations = set(
            connection.execute(
                text(
                    "SELECT DISTINCT nation_id FROM save_player_snapshots "
                    "WHERE save_import_id = :import_id AND nation_id IS NOT NULL"
                ),
                {"import_id": schema.id},
            ).scalars()
        )
    assert schema.counts.players == 100
    assert named == 229
    assert per_nation == 251
    # Three nation.name aggregate rows exist: two from the adapter's own fmsave
    # registry evidence and ours from the external map. Only ours may be verified.
    assert aggregate_total == 3
    assert len(aggregate) == 1
    assert aggregate[0].status == "verified"
    assert "229/229 active nations named" in aggregate[0].note
    assert "historical entries N/A" in aggregate[0].note
    # Every unconfirmed name must belong to a nation that actually has a player.
    assert all(int(row.entity_uid) in player_nations for row in gaps)
    assert schema.counts.field_quality_rows == 337
    quality = schema.quality
    assert quality.verified + quality.unconfirmed + quality.not_applicable == 337
    assert quality.missing == 0
