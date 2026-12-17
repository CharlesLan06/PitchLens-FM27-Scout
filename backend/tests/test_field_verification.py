"""Field verification ledger: provenance, 27.2.0 overrides and inheritance."""

from __future__ import annotations

import gc
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from pitchlens_backend.database.models import (
    Base,
    FieldQuality,
    FieldVerification,
    SaveImport,
)
from pitchlens_backend.parser.fmsave_adapter import ADAPTER_VERSION, FieldEvidence
from pitchlens_backend.parser.mapping import SPEC_BY_KEY
from pitchlens_backend.schemas.enums import EntityType, FieldStatus
from pitchlens_backend.services import field_verification as fv

BUILD_2711 = "27.1.1+2511875"
BUILD_2720 = "27.2.0+2531741"
BUILD_2721 = "27.2.1+2536568"

LISTED_2720 = {
    "player.ability.current": "ability.current",
    "player.ability.potential": "ability.potential",
    "player.age": "age",
    "player.club_name": "club_name",
    "player.unique_id": "unique_id",
    "player.contract.wage": "contract.wage",
    "player.contract.value": "contract.value",
    "player.contract.start": "contract.start",
}


def _player_specs():
    return {
        field: spec
        for (entity, field), spec in SPEC_BY_KEY.items()
        if entity is EntityType.PLAYER
    }


def _player_evidence(
    statuses: dict[str, FieldStatus] | None = None,
    *,
    default: FieldStatus = FieldStatus.UNCONFIRMED,
) -> list[FieldEvidence]:
    statuses = statuses or {}
    evidence: list[FieldEvidence] = []
    for (entity, field), spec in SPEC_BY_KEY.items():
        if entity is not EntityType.PLAYER:
            continue
        status = statuses.get(spec.full_name, statuses.get(field, default))
        evidence.append(
            FieldEvidence(
                entity=entity,
                field_name=field,
                status=status,
                present=100,
                total=100,
                note=f"base:{status.value}",
            )
        )
    # Section rows are not field specs and must pass through untouched.
    evidence.append(
        FieldEvidence(
            entity=EntityType.SECTION,
            field_name="player",
            status=FieldStatus.VERIFIED,
            present=1,
            total=1,
            note="section row",
        )
    )
    return evidence


def _resolve(
    evidence: list[FieldEvidence],
    *,
    build: str = BUILD_2720,
    build_number: int = 2531741,
    anchors=None,
):
    return fv.resolve_field_verifications(
        evidence,
        game="FM27",
        build=build,
        build_number=build_number,
        anchors=fv.baseline_anchors() if anchors is None else anchors,
    )


def _by_key(ledger) -> dict[str, fv.VerificationLedgerRow]:
    return {row.field_key: row for row in ledger}


# -- signature ---------------------------------------------------------------


def test_signature_payload_contains_paths_type_unit_adapter_and_mapping():
    spec = SPEC_BY_KEY[(EntityType.PLAYER, "ability.current")]
    payload = fv.signature_payload(spec)
    assert payload["field_key"] == "player.ability.current"
    assert payload["parse_paths"] == [
        f"{spec.model.__name__}.{path}" for path in spec.paths
    ]
    assert payload["parse_paths"]
    assert payload["value_type"] == "int"
    assert payload["unit"] == "ability_rating_1_200"
    assert payload["adapter_version"] == ADAPTER_VERSION
    assert payload["mapping_id"] == fv.FIELD_MAPPING_ID
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    assert fv.compute_field_signature(spec) == hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    # Adapter bump changes the target signature.
    assert fv.compute_field_signature(spec, adapter_version="999") != fv.compute_field_signature(spec)


def test_money_fields_declare_raw_integer_unit_and_dates_declare_iso_date():
    for field in ("contract.wage", "contract.value"):
        _type, unit = fv.field_type_unit(SPEC_BY_KEY[(EntityType.PLAYER, field)])
        assert _type == "int"
        assert unit == "archive_raw_integer"
    _type, unit = fv.field_type_unit(SPEC_BY_KEY[(EntityType.PLAYER, "contract.start")])
    assert (_type, unit) == ("date", "calendar_date_iso8601")


# -- 27.2.0 user override ----------------------------------------------------


def test_2720_only_listed_fields_verified_as_user_override():
    registry = {field: spec.registry_status() for field, spec in _player_specs().items()}
    # The fmsave registry keeps all eight listed fields unconfirmed.
    for full_key, field in LISTED_2720.items():
        assert registry[field] is FieldStatus.UNCONFIRMED, full_key
    evidence = _player_evidence({field: registry[field] for field in registry})
    resolved, ledger = _resolve(evidence)
    rows = _by_key(ledger)

    for full_key in LISTED_2720:
        row = rows[full_key]
        assert row.verification_state == "verified"
        assert row.verification_source == "user_override"
        assert row.inherited_from_build is None
        assert row.evidence_ref == fv.USER_OVERRIDE_REFERENCE
        assert len(row.field_signature or "") == 64
    # Nothing else was upgraded.
    upgraded = {
        key
        for key, row in rows.items()
        if row.verification_state == "verified"
        and registry[key.removeprefix("player.")] is not FieldStatus.VERIFIED
    }
    assert upgraded == set(LISTED_2720)
    for key, row in rows.items():
        if key in LISTED_2720:
            continue
        assert row.verification_source != "user_override"
        if row.verification_state == "verified":
            assert row.verification_source == "fmsave_verified"
    resolved_status = {item.field_name: item.status for item in resolved}
    for field in registry:
        if f"player.{field}" in LISTED_2720:
            assert resolved_status[field] is FieldStatus.VERIFIED
    # Section rows are not in the ledger.
    assert all(not row.field_key.startswith("section.") for row in ledger)


def test_2720_unreadable_or_not_applicable_fields_are_not_forced_verified():
    statuses = {
        full_key.removeprefix("player."): FieldStatus.UNCONFIRMED
        for full_key in LISTED_2720
    }
    # The adapter reports unreadable fields as missing (present=0) and
    # inapplicable fields as not_applicable; neither may be overridden.
    statuses["age"] = FieldStatus.MISSING
    statuses["club_name"] = FieldStatus.NOT_APPLICABLE
    evidence = _player_evidence(statuses, default=FieldStatus.UNCONFIRMED)
    resolved, ledger = _resolve(evidence)
    rows = _by_key(ledger)
    assert rows["player.age"].verification_state == "missing"
    assert rows["player.age"].verification_source is None
    assert rows["player.club_name"].verification_state == "not_applicable"
    assert rows["player.club_name"].verification_source is None
    # The explicit user override applies only to readable, present fields.
    verified_overrides = {
        key for key, row in rows.items() if row.verification_source == "user_override"
    }
    assert "player.age" not in verified_overrides
    assert "player.club_name" not in verified_overrides
    by_field = {item.field_name: item for item in resolved}
    assert by_field["age"].status is FieldStatus.MISSING
    assert by_field["club_name"].status is FieldStatus.NOT_APPLICABLE
    # The remaining listed fields are readable and get the user override.
    assert all(rows[key].verification_state == "verified" for key in set(LISTED_2720) - {"player.age", "player.club_name"})


def test_override_is_exact_build_only():
    evidence = _player_evidence(default=FieldStatus.UNCONFIRMED)
    for build, number in (("27.2.0+2600000", 2600000), ("27.2.0", 2531741), ("27.2.1+2536568", 2536568)):
        _resolved, ledger = _resolve(evidence, build=build, build_number=number)
        rows = _by_key(ledger)
        assert not any(row.verification_source == "user_override" for row in ledger)
        # These builds are later than 27.1.1 and match its anchors, so the
        # fields inherit from 27.1.1 manual/fmsave evidence -- never from the
        # 27.2.0 user override (which is not stored as an anchor).
        assert rows["player.ability.current"].verification_source == "inherited_build"
        assert rows["player.ability.current"].inherited_from_build == BUILD_2711


def test_baseline_anchors_never_contain_2720_manual_spotcheck():
    anchors = fv.baseline_anchors()
    assert {(anchor.build, anchor.source) for anchor in anchors} == {
        (BUILD_2711, "manual_spotcheck"),
        (BUILD_2711, "fmsave_verified"),
    }
    assert len([a for a in anchors if a.source == "manual_spotcheck"]) == 7
    assert not any(anchor.build == BUILD_2720 for anchor in anchors)
    assert not any(anchor.source == "user_override" for anchor in anchors)


# -- cross-build inheritance -------------------------------------------------


def test_future_build_inherits_matching_signature_as_inherited_build():
    registry = {field: spec.registry_status() for field, spec in _player_specs().items()}
    evidence = _player_evidence(registry)
    _resolved, ledger = _resolve(
        evidence, build=BUILD_2721, build_number=2536568
    )
    rows = _by_key(ledger)
    for full_key in LISTED_2720:
        row = rows[full_key]
        assert row.verification_state == "verified", full_key
        assert row.verification_source == "inherited_build", full_key
        assert row.inherited_from_build == BUILD_2711, full_key
        assert row.field_signature == fv.compute_field_signature(
            SPEC_BY_KEY[(EntityType.PLAYER, full_key.removeprefix("player."))]
        )
    assert "继承自已验证 build" in (rows["player.ability.current"].note or "")
    # Not a user_override inheritance: the override never becomes an anchor.
    assert not any(row.verification_source == "user_override" for row in ledger)
    # Fields with no anchor remain unconfirmed and are not wrapped as verified.
    for unverified in ("player.uid", "player.name", "player.nation_id", "player.club_uid"):
        assert rows[unverified].verification_state == "unconfirmed"
        assert rows[unverified].verification_source is None


def test_signature_mismatch_falls_back_to_unconfirmed_with_hint(monkeypatch):
    evidence = _player_evidence(default=FieldStatus.UNCONFIRMED)
    # Simulate a unit/type change in the current adapter mapping for one field.
    original = fv.field_type_unit

    def changed_unit(spec):
        if spec.full_name == "player.age":
            return ("str", "years_as_text")
        return original(spec)

    anchors = fv.baseline_anchors()
    monkeypatch.setattr(fv, "field_type_unit", changed_unit)
    _resolved, ledger = _resolve(evidence, build=BUILD_2721, build_number=2536568, anchors=anchors)
    rows = _by_key(ledger)
    age = rows["player.age"]
    assert age.verification_state == "unconfirmed"
    assert age.verification_source is None
    assert age.inherited_from_build is None
    assert fv.SIGNATURE_CHANGED_HINT in (age.note or "")
    # Other fields with unchanged signatures still inherit.
    assert rows["player.ability.current"].verification_source == "inherited_build"
    assert rows["player.contract.start"].verification_source == "inherited_build"


def test_adapter_version_change_invalidates_inheritance(monkeypatch):
    evidence = _player_evidence(default=FieldStatus.UNCONFIRMED)
    monkeypatch.setattr(fv, "ADAPTER_VERSION", "9.9.9")
    _resolved, ledger = _resolve(evidence, build=BUILD_2721, build_number=2536568)
    rows = _by_key(ledger)
    for full_key in LISTED_2720:
        assert rows[full_key].verification_state == "unconfirmed", full_key
        assert fv.SIGNATURE_CHANGED_HINT in (rows[full_key].note or "")


def test_missing_stays_missing_and_not_applicable_stays_not_applicable():
    evidence = _player_evidence(default=FieldStatus.UNCONFIRMED)
    evidence = [
        FieldEvidence(
            entity=item.entity,
            field_name=item.field_name,
            status=(
                FieldStatus.MISSING
                if item.field_name == "age"
                else FieldStatus.NOT_APPLICABLE
                if item.field_name == "club_name"
                else item.status
            ),
            present=0 if item.field_name in ("age", "club_name") else item.present,
            total=item.total,
            note=item.note,
        )
        for item in evidence
    ]
    resolved, ledger = _resolve(evidence, build=BUILD_2721, build_number=2536568)
    rows = _by_key(ledger)
    for key, expected in (("player.age", "missing"), ("player.club_name", "not_applicable")):
        assert rows[key].verification_state == expected
        assert rows[key].verification_source is None
        assert rows[key].inherited_from_build is None
    by_field = {item.field_name: item for item in resolved}
    assert by_field["age"].status is FieldStatus.MISSING
    assert by_field["club_name"].status is FieldStatus.NOT_APPLICABLE
    assert rows["player.ability.current"].verification_source == "inherited_build"


def test_user_override_is_never_used_as_an_anchor():
    spec = SPEC_BY_KEY[(EntityType.PLAYER, "ability.current")]
    override_only_anchor = fv.VerificationAnchor(
        game="FM27",
        build=BUILD_2720,
        build_number=2531741,
        field_key=spec.full_name,
        source="user_override",
        evidence_ref=fv.USER_OVERRIDE_REFERENCE,
        field_signature=fv.compute_field_signature(spec),
        note="synthetic override anchor",
    )
    _resolved, ledger = _resolve(
        _player_evidence(default=FieldStatus.UNCONFIRMED),
        build=BUILD_2721,
        build_number=2536568,
        anchors=[override_only_anchor],
    )
    rows = _by_key(ledger)
    assert rows["player.ability.current"].verification_state == "unconfirmed"
    assert rows["player.ability.current"].verification_source is None
    assert rows["player.ability.current"].inherited_from_build is None


def test_quality_counts_are_unchanged_by_provenance():
    from collections import Counter

    registry = {field: spec.registry_status() for field, spec in _player_specs().items()}
    evidence = _player_evidence(registry)
    resolved, ledger = _resolve(evidence)
    before = Counter(item.status.value for item in evidence if item.entity == EntityType.PLAYER)
    after = Counter(item.status.value for item in resolved if item.entity == EntityType.PLAYER)
    assert before != after  # eight fields move from unconfirmed to verified
    assert sum(after.values()) == sum(before.values())
    assert after["verified"] == before["verified"] + 8
    assert after["unconfirmed"] == before["unconfirmed"] - 8
    assert dict(Counter(row.verification_state for row in ledger)) == dict(after)
    sources = Counter(
        row.verification_source for row in ledger if row.verification_state == "verified"
    )
    assert sources == {"fmsave_verified": before["verified"], "user_override": 8}
    # Sources are a separate distribution over verified rows; four-state totals
    # are unaffected by adding the source dimension.
    assert sum(sources.values()) == after["verified"]


# -- persistence / backfill --------------------------------------------------


def _add_import(
    session: Session,
    *,
    import_id: str,
    build: str,
    build_number: int,
    rows: list[tuple[str, str, str | None]],
    quality: dict[str, int],
) -> None:
    session.add(
        SaveImport(
            id=import_id,
            file_hash=("a" if build_number == 2511875 else "b") * 64,
            file_name="fixture.fm",
            game_version="FM27",
            build=build,
            build_number=build_number,
            known_build=False,
            is_experimental=True,
            status="ready",
            started_at=datetime.now(timezone.utc),
            counts_json={"field_quality_rows": len(rows)},
            quality_json=quality,
            timings_json={},
            warnings_json=[],
        )
    )
    session.flush()
    session.add_all(
        [
            FieldQuality(
                save_import_id=import_id,
                entity_type="player",
                entity_uid="*",
                field_name=name,
                status=status,
                note=note,
            )
            for name, status, note in rows
        ]
    )
    session.flush()


def _fixture_rows():
    rows_2711 = [
        ("ability.current", "verified", "human evidence CA 17/17 2026-12-05"),
        ("ability.potential", "verified", "human evidence PA 17/17 2026-12-05"),
        ("age", "verified", "human evidence age 2026-12-17"),
        ("club_name", "verified", "human evidence club 2026-12-17"),
        ("unique_id", "verified", "human evidence uid 2026-12-17"),
        ("contract.wage", "verified", "human evidence wage 2026-12-17"),
        ("contract.start", "verified", "human evidence start 2026-12-17"),
        ("contract.value", "verified", "fmsave registry note"),
        ("contract.end", "verified", "fmsave registry note"),
        ("attributes.passing", "verified", "fmsave registry note"),
        ("uid", "unconfirmed", "not manually checked"),
        ("name", "unconfirmed", "not manually checked"),
        ("nation_id", "unconfirmed", "not manually checked"),
        ("club_uid", "unconfirmed", "not manually checked"),
        ("ability.potential_range_code", "not_applicable", "not applicable"),
    ]
    rows_2720 = [
        ("ability.current", "unconfirmed", "registry unconfirmed"),
        ("ability.potential", "unconfirmed", "registry unconfirmed"),
        ("age", "unconfirmed", "registry unconfirmed"),
        ("club_name", "unconfirmed", "registry unconfirmed"),
        ("unique_id", "unconfirmed", "registry unconfirmed"),
        ("contract.wage", "unconfirmed", "registry unconfirmed"),
        ("contract.value", "unconfirmed", "registry unconfirmed"),
        ("contract.start", "unconfirmed", "registry unconfirmed"),
        ("contract.end", "verified", "fmsave registry note"),
        ("attributes.passing", "verified", "fmsave registry note"),
        ("uid", "unconfirmed", "registry unconfirmed"),
        ("name", "unconfirmed", "registry unconfirmed"),
        ("nation_id", "unconfirmed", "registry unconfirmed"),
        ("club_uid", "unconfirmed", "registry unconfirmed"),
        ("ability.potential_range_code", "not_applicable", "not applicable"),
    ]
    return rows_2711, rows_2720


def _in_memory_session() -> Session:
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    return Session(engine)


def test_backfill_upgrades_only_2720_listed_rows_and_preserves_manual_evidence():
    rows_2711, rows_2720 = _fixture_rows()
    quality_2711 = {"verified": 10, "unconfirmed": 4, "missing": 0, "not_applicable": 1}
    quality_2720 = {"verified": 2, "unconfirmed": 12, "missing": 0, "not_applicable": 1}
    session = _in_memory_session()
    try:
        _add_import(
            session,
            import_id="imp-2711",
            build=BUILD_2711,
            build_number=2511875,
            rows=rows_2711,
            quality=quality_2711,
        )
        _add_import(
            session,
            import_id="imp-2720",
            build=BUILD_2720,
            build_number=2531741,
            rows=rows_2720,
            quality=quality_2720,
        )
        stats = fv.backfill_existing_imports(session)
        session.commit()
        assert stats["anchors"] == 8
        assert stats["upgraded_rows"] == 8
        assert stats["imports"] == 2

        def quality(import_id):
            return {
                row.field_name: row
                for row in session.scalars(
                    select(FieldQuality).where(FieldQuality.save_import_id == import_id)
                ).all()
            }

        def ledger(import_id):
            rows = session.scalars(
                select(FieldVerification).where(
                    FieldVerification.save_import_id == import_id
                )
            ).all()
            return {row.field_key: row for row in rows}

        q2720 = quality("imp-2720")
        l2720 = ledger("imp-2720")
        for full_key, field in LISTED_2720.items():
            assert q2720[field].status == "verified", full_key
            assert "用户指定验证，未人工对拍" in (q2720[field].note or "")
            row = l2720[full_key]
            assert row.verification_state == "verified"
            assert row.verification_source == "user_override"
            assert row.inherited_from_build is None
            assert row.evidence_ref == fv.USER_OVERRIDE_REFERENCE
            assert row.field_signature == fv.compute_field_signature(
                SPEC_BY_KEY[(EntityType.PLAYER, field)]
            )
            assert row.updated_at is not None
        for field in ("uid", "name", "nation_id", "club_uid"):
            assert q2720[field].status == "unconfirmed"
            assert q2720[field].note == "registry unconfirmed"
            assert l2720[f"player.{field}"].verification_state == "unconfirmed"
            assert l2720[f"player.{field}"].verification_source is None
        assert q2720["ability.potential_range_code"].status == "not_applicable"
        assert l2720["player.ability.potential_range_code"].verification_state == "not_applicable"
        assert l2720["player.ability.potential_range_code"].verification_source is None
        assert q2720["contract.end"].note == "fmsave registry note"
        assert l2720["player.contract.end"].verification_source == "fmsave_verified"
        assert l2720["player.attributes.passing"].verification_source == "fmsave_verified"
        assert q2720["ability.current"].note.startswith("registry unconfirmed; 用户指定验证")

        # No fabricated manual_spotcheck rows for 27.2.0.
        assert not any(
            row.verification_source == "manual_spotcheck" for row in l2720.values()
        )
        anchors_after = fv.load_anchors(session)
        assert all(anchor.build == BUILD_2711 for anchor in anchors_after)
        assert all(anchor.source != "user_override" for anchor in anchors_after)

        # Existing 27.1.1 manual evidence is untouched and classified correctly.
        q2711 = quality("imp-2711")
        l2711 = ledger("imp-2711")
        manual_fields = {"ability.current", "ability.potential", "age", "club_name", "unique_id", "contract.wage", "contract.start"}
        for field in manual_fields:
            assert q2711[field].status == "verified"
            assert q2711[field].note == dict((r[0], r[2]) for r in rows_2711)[field]
            assert l2711[f"player.{field}"].verification_source == "manual_spotcheck"
        assert l2711["player.contract.value"].verification_source == "fmsave_verified"
        assert l2711["player.age"].verification_source == "manual_spotcheck"

        # Counts are recounted from the same rows; source is a separate view.
        imp2720 = session.get(SaveImport, "imp-2720")
        imp2711 = session.get(SaveImport, "imp-2711")
        assert imp2720.quality_json == {"verified": 10, "unconfirmed": 4, "missing": 0, "not_applicable": 1}
        assert imp2711.quality_json == quality_2711
        assert sum(imp2720.quality_json.values()) == len(q2720)
        assert sum(imp2711.quality_json.values()) == len(q2711)
        source_counts = dict(
            session.execute(
                select(FieldVerification.verification_source, func.count())
                .where(
                    FieldVerification.save_import_id == "imp-2720",
                    FieldVerification.verification_state == "verified",
                )
                .group_by(FieldVerification.verification_source)
            ).all()
        )
        assert source_counts == {"fmsave_verified": 2, "user_override": 8}
        assert sum(source_counts.values()) == imp2720.quality_json["verified"]

        # Idempotent re-run: nothing is re-resolved or overwritten.
        again = fv.backfill_existing_imports(session)
        assert again["imports"] == 0
        assert again["upgraded_rows"] == 0
        assert session.scalar(
            select(func.count()).select_from(FieldVerification).where(
                FieldVerification.save_import_id.is_not(None)
            )
        ) == 30
    finally:
        session.close()


def test_import_service_writes_ledger_matching_quality_rows(service, session_factory, synthetic_save: Path):
    summary = service.import_save(synthetic_save)
    with session_factory() as session:
        quality = {
            f"{row.entity_type}.{row.field_name}": row.status
            for row in session.scalars(
                select(FieldQuality).where(
                    FieldQuality.save_import_id == summary.id,
                    FieldQuality.entity_uid == "*",
                )
            ).all()
        }
        ledger = {
            row.field_key: row
            for row in session.scalars(
                select(FieldVerification).where(
                    FieldVerification.save_import_id == summary.id
                )
            ).all()
        }
        assert ledger, "import must persist provenance rows"
        assert set(ledger) <= set(quality)
        for key, row in ledger.items():
            assert row.verification_state == quality[key]
            assert row.field_signature and len(row.field_signature) == 64
            if row.verification_state == "verified":
                assert row.verification_source in fv.VERIFICATION_SOURCES
                # No inherited evidence on a first FM26 import.
                assert row.verification_source != "inherited_build"
            else:
                assert row.verification_source is None
        # Four-state counts still cover every registry row; provenance adds none.
        registry_count = session.scalar(
            select(func.count()).select_from(FieldQuality).where(
                FieldQuality.save_import_id == summary.id,
                FieldQuality.entity_uid == "*",
            )
        )
        total_rows = session.scalar(
            select(func.count()).select_from(FieldQuality).where(
                FieldQuality.save_import_id == summary.id,
            )
        )
        assert sum(summary.quality.model_dump().values()) == total_rows
        assert total_rows >= registry_count
        assert len(ledger) <= registry_count


@pytest.fixture(scope="module", autouse=True)
def _collect_after_module():
    """Release ORM/session cycles before later timing-sensitive suites run."""
    yield
    gc.collect()
