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
        _import(other_engine, synthetic_save, nation_names=resolver)
        with other_engine.connect() as connection:
            names = dict(
                connection.execute(text("SELECT nation_id, name FROM nations")).all()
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
    assert "verified" in by_uid["*"].note or "resolved" in by_uid["*"].note

    unmapped = [
        row
        for uid, row in by_uid.items()
        if uid not in ("*", str(target.nation_id))
    ]
    for row in unmapped:
        assert row.status == "unconfirmed"
        assert row.note == "source: external_map, missing in map"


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
    assert all(row.status == "unconfirmed" for row in rows)
    per_nation_rows = [row for row in rows if row.entity_uid != "*"]
    assert all("missing in map" in (row.note or "") for row in per_nation_rows)


def test_default_bundled_map_loads() -> None:
    from pitchlens_backend.services.nation_name_resolver import (
        default_nation_map_path,
        load_default_nation_resolver,
    )

    path = default_nation_map_path()
    assert path is not None and path.is_file()
    resolver = load_default_nation_resolver()
    assert len(resolver) == 227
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
    """Real IDs imported without an explicit --nation-map resolve 227/251."""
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
                "SELECT COUNT(*) FROM field_quality "
                "WHERE entity_type = 'nation' AND entity_uid = '*'"
            )
        ).scalar_one()
    assert schema.counts.players == 100
    assert named == 227
    assert per_nation == 251
    assert aggregate == 3
    assert schema.counts.field_quality_rows == 337
    assert schema.quality.verified == 288
    assert schema.quality.unconfirmed == 48
    assert schema.quality.missing == 0
    assert schema.quality.not_applicable == 1
