"""Import service behaviour: transactionality, idempotency, and failure rows."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import func, select

from pitchlens_backend.database.models import (
    Club,
    FieldQuality,
    Nation,
    Player,
    SaveImport,
    SavePlayerSnapshot,
)
from pitchlens_backend.parser.errors import (
    ImportFailedError,
    SaveNotFoundError,
    SectionDecodeError,
)
from pitchlens_backend.parser.fmsave_adapter import FmSaveAdapter
from pitchlens_backend.parser.version_detector import VersionInfo
from pitchlens_backend.schemas.enums import FieldStatus, ImportStatus, SupportTier
from pitchlens_backend.schemas.player import ATTRIBUTE_GROUPS
from pitchlens_backend.services.import_service import (
    ImportConfig,
    ImportService,
    copy_and_hash,
    hash_file,
)


def count(session_factory, model: type) -> int:
    with session_factory() as session:
        return int(session.scalar(select(func.count()).select_from(model)) or 0)


def test_import_fixture_persists_expected_counts(service, session_factory, synthetic_save):
    summary = service.import_save(synthetic_save)

    assert summary.status is ImportStatus.READY
    assert summary.duplicate is False
    assert summary.game_version == "FM26"
    assert summary.build == "26.3.2+2329565"
    assert summary.known_build is True
    assert summary.is_experimental is False
    assert summary.counts.players == 4
    assert summary.counts.snapshots == 4
    assert summary.counts.clubs == 3
    assert summary.counts.nations == 251
    assert summary.counts.field_quality_rows >= 80
    assert summary.completed_at is not None

    assert count(session_factory, SaveImport) == 1
    assert count(session_factory, Player) == 4
    assert count(session_factory, SavePlayerSnapshot) == 4
    assert count(session_factory, Club) == 3
    assert count(session_factory, Nation) == 251


def test_snapshot_nullability_and_materialized_columns(service, session_factory, synthetic_save):
    service.import_save(synthetic_save)
    with session_factory() as session:
        snapshot = session.scalars(
            select(SavePlayerSnapshot).where(SavePlayerSnapshot.player_uid == 900002)
        ).one()
        assert snapshot.ca == 100
        assert snapshot.pa is None  # null, never zero
        assert snapshot.quality_status == FieldStatus.UNCONFIRMED.value
        assert snapshot.age == 26
        assert snapshot.primary_position
        assert snapshot.positions_json
        assert sum(len(group) for group in snapshot.attributes_json.values()) == 52
        assert set(snapshot.attributes_json) == set(ATTRIBUTE_GROUPS)
        assert all(
            len(snapshot.attributes_json[group]) == len(names)
            for group, names in ATTRIBUTE_GROUPS.items()
        )
        assert {
            name
            for group, values in snapshot.attributes_json.items()
            for name in values
        } == {
            name for names in ATTRIBUTE_GROUPS.values() for name in names
        }


def test_reimport_by_hash_is_idempotent(service, session_factory, synthetic_save):
    first = service.import_save(synthetic_save)
    second = service.import_save(synthetic_save)

    assert second.duplicate is True
    assert second.id == first.id
    assert count(session_factory, SaveImport) == 1
    assert count(session_factory, SavePlayerSnapshot) == 4
    assert count(session_factory, Player) == 4


def test_import_marks_unconfirmed_and_not_applicable(service, session_factory, synthetic_save):
    service.import_save(synthetic_save)
    with session_factory() as session:
        rows = session.execute(
            select(FieldQuality.field_name, FieldQuality.status)
        ).all()
    statuses = dict(rows)

    assert statuses["ability.current"] == FieldStatus.UNCONFIRMED.value
    assert statuses["ability.potential"] == FieldStatus.UNCONFIRMED.value
    assert statuses["ability.potential_range_code"] == FieldStatus.NOT_APPLICABLE.value
    attribute_rows = {name: value for name, value in statuses.items() if name.startswith("attributes.")}
    assert len(attribute_rows) == 52
    assert set(attribute_rows.values()) == {FieldStatus.VERIFIED.value}


def test_import_does_not_modify_source(service, synthetic_save):
    before_hash = hash_file(synthetic_save)
    before = synthetic_save.stat()
    service.import_save(synthetic_save)
    after_hash = hash_file(synthetic_save)
    after = synthetic_save.stat()

    assert after_hash == before_hash
    assert (after.st_size, after.st_mtime_ns) == (before.st_size, before.st_mtime_ns)


def test_missing_source_is_rejected_without_side_effects(service, session_factory, tmp_path: Path):
    with pytest.raises(SaveNotFoundError):
        service.import_save(tmp_path / "does-not-exist.fm")
    assert count(session_factory, SaveImport) == 0


def test_copy_and_hash_detects_same_bytes(tmp_path: Path, synthetic_save):
    destination = tmp_path / "copy.fm"
    copied_hash, copied_size = copy_and_hash(synthetic_save, destination)
    original_hash, original_size = hash_file(synthetic_save)
    assert copied_hash == original_hash
    assert copied_size == original_size
    assert destination.read_bytes() == synthetic_save.read_bytes()


class ExplodingAdapter:
    """Wraps a real adapter and fails halfway through the player stream."""

    def __init__(self, inner: FmSaveAdapter) -> None:
        self.inner = inner
        self.version = inner.version
        self.fmsave_version = inner.fmsave_version
        self.adapter_version = inner.adapter_version
        self.warnings = list(inner.warnings)
        self.section_errors = inner.section_errors

    def iter_nations(self) -> Iterator[dict[str, Any]]:
        return self.inner.iter_nations()

    def iter_clubs(self) -> Iterator[dict[str, Any]]:
        return self.inner.iter_clubs()

    def iter_players(self) -> Iterator[dict[str, Any]]:
        for index, row in enumerate(self.inner.iter_players()):
            if index == 2:
                error = SectionDecodeError("players", "synthetic decode failure")
                self.section_errors["players"] = f"{type(error).__name__}: {error}"
                raise error
            yield row

    def aggregate_field_evidence(self):
        return self.inner.aggregate_field_evidence()

    def section_evidence(self):
        return self.inner.section_evidence()

    def close(self) -> None:
        self.inner.close()


class UnsupportedAdapter:
    version = VersionInfo(
        game="FM99",
        build="99.0.0+1",
        build_number=1,
        known_build=False,
        db_version=None,
        game_date=None,
        save_name="unsupported",
        sections=1,
        support_tier=SupportTier.UNSUPPORTED,
        unverified_fields=(),
    )
    fmsave_version = "test"
    adapter_version = "test"
    warnings: list[str] = []
    section_errors: list[Any] = []

    def iter_nations(self):
        return iter(())

    def iter_clubs(self):
        return iter(())

    def iter_players(self):
        return iter(())

    def aggregate_field_evidence(self):
        return []

    def section_evidence(self):
        return []

    def close(self) -> None:
        pass


def test_midstream_failure_rolls_back_and_records_error(
    engine, tmp_path: Path, session_factory, synthetic_save
):
    service = ImportService(
        session_factory,
        config=ImportConfig(chunk_size=2, temp_root=tmp_path / "temp"),
        adapter_factory=lambda path: ExplodingAdapter(FmSaveAdapter.open(path)),
    )
    with pytest.raises(ImportFailedError) as excinfo:
        service.import_save(synthetic_save)

    assert "synthetic decode failure" in str(excinfo.value)
    assert count(session_factory, SaveImport) == 1
    assert count(session_factory, Player) == 0
    assert count(session_factory, SavePlayerSnapshot) == 0
    assert count(session_factory, Club) == 0
    assert count(session_factory, Nation) == 0

    failed = service.get_import(excinfo.value.import_id)
    assert failed is not None
    assert failed.status is ImportStatus.FAILED
    assert failed.error_message is not None
    assert "synthetic decode failure" in failed.error_message
    assert failed.completed_at is not None
    # Section-level diagnostics are still recorded for the failed import.
    assert count(session_factory, FieldQuality) > 0


def test_unsupported_build_fails_closed(tmp_path: Path, session_factory, synthetic_save):
    service = ImportService(
        session_factory,
        config=ImportConfig(chunk_size=2, temp_root=tmp_path / "temp"),
        adapter_factory=lambda path: UnsupportedAdapter(),
    )
    with pytest.raises(ImportFailedError) as excinfo:
        service.import_save(synthetic_save)

    assert "outside the supported import policy" in str(excinfo.value)
    failed = service.get_import(excinfo.value.import_id)
    assert failed is not None
    assert failed.status is ImportStatus.FAILED
    assert failed.known_build is False
    assert failed.error_message is not None
    assert "outside the supported import policy" in failed.error_message
