"""Field-level verification ledger, signatures and cross-build inheritance.

``field_quality`` keeps the four-state view (verified / unconfirmed / missing /
not_applicable).  This module adds the provenance behind a ``verified`` row:
which evidence supports it and whether it was inherited from an earlier build.

Inheritance rules
-----------------
* Only ``manual_spotcheck`` and ``fmsave_verified`` build anchors inherit.
* ``user_override`` is recorded per import and never used as an anchor.
* A later build inherits only when the field signature is identical.
* A signature mismatch leaves the field ``unconfirmed`` with an explicit
  "字段签名变化，需重新对拍" note; missing / not_applicable pass through.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, replace
from datetime import datetime, timezone
from typing import Iterable, Sequence

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..database.models import FieldQuality, FieldVerification, SaveImport
from ..parser.fmsave_adapter import ADAPTER_VERSION, FieldEvidence
from ..parser.mapping import FIELD_MAPPING_ID, SPEC_BY_KEY, FieldSpec
from ..schemas.enums import EntityType, FieldStatus
from .field_validation import (
    MANUAL_VERIFICATIONS,
    REFERENCE,
    SOURCE_VERIFICATIONS,
    V120_REFERENCE,
)

SOURCE_FMSAVE = "fmsave_verified"
SOURCE_MANUAL = "manual_spotcheck"
SOURCE_INHERITED = "inherited_build"
SOURCE_USER_OVERRIDE = "user_override"
VERIFICATION_SOURCES: tuple[str, ...] = (
    SOURCE_FMSAVE,
    SOURCE_MANUAL,
    SOURCE_INHERITED,
    SOURCE_USER_OVERRIDE,
)
#: Sources that can act as build anchors for later builds.
INHERITABLE_SOURCES: tuple[str, ...] = (SOURCE_MANUAL, SOURCE_FMSAVE)

SOURCE_LABELS: dict[str, str] = {
    SOURCE_FMSAVE: "fmsave 注册表已验证",
    SOURCE_MANUAL: "人工对拍已验证",
    SOURCE_INHERITED: "继承自已验证 build",
    SOURCE_USER_OVERRIDE: "用户指定验证，未人工对拍",
}
SOURCE_LABELS_EN: dict[str, str] = {
    SOURCE_FMSAVE: "fmsave registry verified",
    SOURCE_MANUAL: "manual spot-check verified",
    SOURCE_INHERITED: "inherited from a verified build",
    SOURCE_USER_OVERRIDE: "user override, not manually cross-checked",
}
SIGNATURE_CHANGED_HINT = "字段签名变化，需重新对拍"
SIGNATURE_SCHEMA = "pitchlens.field_signature.v1"

#: Adapter version under which the existing manual / fmsave evidence was
#: gathered.  Anchor signatures are pinned to it so that bumping
#: ``ADAPTER_VERSION`` in the adapter changes target signatures and forces a
#: fresh cross-check instead of silently inheriting old evidence.
ANCHOR_ADAPTER_VERSION = "2a.1"

USER_OVERRIDE_REFERENCE = "docs/v1.2.0_build_verification.md#user-override-2720"
USER_OVERRIDE_NOTE = (
    "用户指定验证，未人工对拍：用户明确要求，无需人工对拍。"
    "verification_source=user_override，不是 manual_spotcheck 或 fmsave 对拍记录。"
)


@dataclass(frozen=True)
class UserOverride:
    game: str
    build: str
    field_keys: tuple[str, ...]
    evidence_ref: str
    note: str


def _player_key(field: str) -> str:
    return f"player.{field}"


#: 27.2.0 specified fields.  Exact game+build match only: demo databases use a
#: different build string and are therefore never promoted.
USER_OVERRIDES: tuple[UserOverride, ...] = (
    UserOverride(
        game="FM27",
        build="27.2.0+2531741",
        field_keys=(
            _player_key("ability.current"),
            _player_key("ability.potential"),
            _player_key("age"),
            _player_key("club_name"),
            _player_key("unique_id"),
            _player_key("contract.wage"),
            _player_key("contract.value"),
            _player_key("contract.start"),
        ),
        evidence_ref=USER_OVERRIDE_REFERENCE,
        note=USER_OVERRIDE_NOTE,
    ),
)

_ATTRIBUTE_TYPE_UNIT = ("int", "attribute_display_1_20")
_PLAYER_TYPE_UNITS: dict[str, tuple[str, str]] = {
    "uid": ("int", "fmsave_row_id"),
    "unique_id": ("int", "game_unique_id"),
    "name": ("str", "display_text"),
    "age": ("int", "years_at_save_date"),
    "nation_id": ("int", "fmsave_nation_id"),
    "club_uid": ("int", "fmsave_club_uid"),
    "club_name": ("str", "display_text"),
    "positions": ("composite", "positions_registry"),
    "ability.current": ("int", "ability_rating_1_200"),
    "ability.potential": ("int", "ability_rating_1_200"),
    "ability.potential_range_code": ("int", "ability_rating_1_200"),
    # Financial fields stay in the archive's raw integer unit; no currency
    # conversion is implied or performed.
    "contract.wage": ("int", "archive_raw_integer"),
    "contract.value": ("int", "archive_raw_integer"),
    "contract.start": ("date", "calendar_date_iso8601"),
    "contract.end": ("date", "calendar_date_iso8601"),
    "contract.squad_status": ("str", "archive_enum"),
    "contract.kind": ("str", "archive_enum"),
    "contract.on_loan": ("bool", "boolean"),
}
_CLUB_TYPE_UNITS: dict[str, tuple[str, str]] = {
    "uid": ("int", "fmsave_row_id"),
    "unique_id": ("int", "game_unique_id"),
    "name": ("str", "display_text"),
    "short_name": ("str", "display_text"),
    "nation_id": ("int", "fmsave_reference_id"),
    "fa_nation_id": ("int", "fmsave_reference_id"),
    "city_id": ("int", "fmsave_reference_id"),
    "reputation": ("int", "archive_rating_raw"),
    "last_league_position": ("int", "league_position"),
    "parent_club_uid": ("int", "fmsave_club_uid"),
    "parent_club_name": ("str", "display_text"),
    "teams": ("int", "count"),
    "gender": ("str", "archive_enum"),
}
_NATION_TYPE_UNITS: dict[str, tuple[str, str]] = {
    "nation_id": ("int", "fmsave_reference_id"),
    "database_id": ("int", "fmsave_reference_id"),
    "name": ("str", "display_text"),
}


def field_type_unit(spec: FieldSpec) -> tuple[str, str]:
    """Return the declared value type and unit for ``spec``."""
    if spec.entity is EntityType.PLAYER:
        if spec.field.startswith("attributes."):
            return _ATTRIBUTE_TYPE_UNIT
        mapping = _PLAYER_TYPE_UNITS
    elif spec.entity is EntityType.CLUB:
        mapping = _CLUB_TYPE_UNITS
    elif spec.entity is EntityType.NATION:
        mapping = _NATION_TYPE_UNITS
    else:
        mapping = {}
    return mapping.get(spec.field, ("unknown", "unclassified"))


def signature_payload(
    spec: FieldSpec, *, adapter_version: str | None = None
) -> dict[str, object]:
    """Canonical payload hashed into ``field_signature``."""
    model_name = spec.model.__name__ if spec.model is not None else None
    paths = [
        f"{model_name}.{path}" if model_name else path for path in spec.paths
    ]
    value_type, unit = field_type_unit(spec)
    return {
        "signature_schema": SIGNATURE_SCHEMA,
        "field_key": spec.full_name,
        "entity": spec.entity.value,
        "field": spec.field,
        "model": model_name,
        "parse_paths": paths,
        "value_type": value_type,
        "unit": unit,
        "adapter_version": adapter_version or ADAPTER_VERSION,
        "mapping_id": FIELD_MAPPING_ID,
    }


def compute_field_signature(
    spec: FieldSpec, *, adapter_version: str | None = None
) -> str:
    payload = signature_payload(spec, adapter_version=adapter_version)
    canonical = json.dumps(
        payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def source_label(source: str | None) -> str | None:
    return SOURCE_LABELS.get(source) if source else None


def build_number_from_string(build: str) -> int:
    tail = build.rsplit("+", 1)[-1]
    return int(tail) if tail.isdigit() else 0


@dataclass(frozen=True)
class VerificationAnchor:
    game: str
    build: str
    build_number: int
    field_key: str
    source: str
    evidence_ref: str | None
    field_signature: str | None
    note: str | None


@dataclass(frozen=True)
class VerificationLedgerRow:
    field_key: str
    verification_state: str
    verification_source: str | None
    evidence_ref: str | None
    inherited_from_build: str | None
    field_signature: str | None
    note: str | None


def baseline_anchors() -> list[VerificationAnchor]:
    """Anchors derived from the existing manual and fmsave evidence records."""
    anchors: list[VerificationAnchor] = []
    for item in MANUAL_VERIFICATIONS:
        spec = SPEC_BY_KEY.get((EntityType.PLAYER, item.field_name))
        if spec is None:
            continue
        reference = (
            REFERENCE
            if item.field_name in ("ability.current", "ability.potential")
            else V120_REFERENCE
        )
        anchors.append(
            VerificationAnchor(
                game=item.game,
                build=item.build,
                build_number=build_number_from_string(item.build),
                field_key=spec.full_name,
                source=SOURCE_MANUAL,
                evidence_ref=reference,
                field_signature=compute_field_signature(
                    spec, adapter_version=ANCHOR_ADAPTER_VERSION
                ),
                note=item.note,
            )
        )
    for field_name, game, build, note in SOURCE_VERIFICATIONS:
        spec = SPEC_BY_KEY.get((EntityType.PLAYER, field_name))
        if spec is None:
            continue
        anchors.append(
            VerificationAnchor(
                game=game,
                build=build,
                build_number=build_number_from_string(build),
                field_key=spec.full_name,
                source=SOURCE_FMSAVE,
                evidence_ref=f"fmsave.field_status({spec.model.__name__}.{','.join(spec.paths)})",
                field_signature=compute_field_signature(
                    spec, adapter_version=ANCHOR_ADAPTER_VERSION
                ),
                note=note,
            )
        )
    return anchors


def _fmsave_evidence_ref(spec: FieldSpec) -> str:
    model_name = spec.model.__name__ if spec.model is not None else "?"
    return f"fmsave.field_status({model_name}.{','.join(spec.paths)})"


def _join_note(base: str | None, extra: str | None) -> str | None:
    if not extra:
        return base
    return f"{base}; {extra}" if base else extra


def resolve_field_verifications(
    evidence: Sequence[FieldEvidence],
    *,
    game: str,
    build: str,
    build_number: int,
    anchors: Sequence[VerificationAnchor],
) -> tuple[list[FieldEvidence], list[VerificationLedgerRow]]:
    """Apply exact-build evidence, user overrides and inheritance.

    Pure function: no database access.  ``anchors`` are the build anchors
    (``save_import_id IS NULL``); per-import rows must never be passed here.
    """
    override = next(
        (item for item in USER_OVERRIDES if item.game == game and item.build == build),
        None,
    )
    override_keys = set(override.field_keys) if override is not None else set()
    exact_anchors = {
        anchor.field_key: anchor
        for anchor in anchors
        if anchor.game == game
        and anchor.build == build
        and anchor.source in INHERITABLE_SOURCES
    }
    latest_prior: dict[str, VerificationAnchor] = {}
    for anchor in anchors:
        if (
            anchor.game != game
            or anchor.source not in INHERITABLE_SOURCES
            or anchor.build_number >= build_number
        ):
            continue
        current = latest_prior.get(anchor.field_key)
        if current is None or (anchor.build_number, anchor.build) > (
            current.build_number,
            current.build,
        ):
            latest_prior[anchor.field_key] = anchor

    resolved: list[FieldEvidence] = []
    ledger: list[VerificationLedgerRow] = []
    for item in evidence:
        spec = SPEC_BY_KEY.get((item.entity, item.field_name))
        if spec is None:
            resolved.append(item)
            continue
        key = spec.full_name
        signature = compute_field_signature(spec)
        state = item.status
        note = item.note
        source: str | None = None
        evidence_ref: str | None = None
        inherited_from: str | None = None

        if state is FieldStatus.UNCONFIRMED:
            if override is not None and key in override_keys:
                # Explicit user directive for this exact build; never recorded
                # as manual_spotcheck or fmsave_verified evidence.
                state = FieldStatus.VERIFIED
                source = SOURCE_USER_OVERRIDE
                evidence_ref = override.evidence_ref
                note = _join_note(note, override.note)
            elif key in exact_anchors:
                anchor = exact_anchors[key]
                if anchor.field_signature == signature:
                    state = FieldStatus.VERIFIED
                    source = anchor.source
                    evidence_ref = anchor.evidence_ref
                    note = _join_note(note, anchor.note)
                else:
                    note = _join_note(
                        note,
                        f"{SIGNATURE_CHANGED_HINT}（build {anchor.build} 的{SOURCE_LABELS.get(anchor.source, anchor.source)}签名与当前不一致）",
                    )
            elif key in latest_prior:
                anchor = latest_prior[key]
                if anchor.field_signature == signature:
                    state = FieldStatus.VERIFIED
                    source = SOURCE_INHERITED
                    inherited_from = anchor.build
                    evidence_ref = anchor.evidence_ref
                    note = _join_note(
                        note,
                        f"{SOURCE_LABELS[SOURCE_INHERITED]} {anchor.build}"
                        f"（{SOURCE_LABELS.get(anchor.source, anchor.source)}，字段签名一致）",
                    )
                else:
                    note = _join_note(
                        note,
                        f"{SIGNATURE_CHANGED_HINT}（此前已验证 build {anchor.build} 的字段签名与当前不一致）",
                    )
        elif state is FieldStatus.VERIFIED:
            source = SOURCE_FMSAVE
            evidence_ref = _fmsave_evidence_ref(spec)

        if state is not item.status or note != item.note:
            resolved.append(replace(item, status=state, note=note))
        else:
            resolved.append(item)
        ledger.append(
            VerificationLedgerRow(
                field_key=key,
                verification_state=state.value,
                verification_source=source,
                evidence_ref=evidence_ref,
                inherited_from_build=inherited_from,
                field_signature=signature,
                note=note,
            )
        )
    return resolved, ledger


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def load_anchors(session: Session) -> list[VerificationAnchor]:
    rows = session.scalars(
        select(FieldVerification)
        .where(FieldVerification.save_import_id.is_(None))
        .order_by(FieldVerification.build_number, FieldVerification.build, FieldVerification.field_key)
    ).all()
    return [
        VerificationAnchor(
            game=row.game,
            build=row.build,
            build_number=row.build_number,
            field_key=row.field_key,
            source=row.verification_source or "",
            evidence_ref=row.evidence_ref,
            field_signature=row.field_signature,
            note=row.note,
        )
        for row in rows
    ]


def ensure_baseline_anchors(session: Session) -> list[VerificationAnchor]:
    """Idempotently persist the existing manual / fmsave evidence as anchors."""
    existing = {
        (row.game, row.build, row.field_key)
        for row in session.execute(
            select(
                FieldVerification.game,
                FieldVerification.build,
                FieldVerification.field_key,
            ).where(FieldVerification.save_import_id.is_(None))
        ).all()
    }
    changed = False
    now = _utcnow()
    for anchor in baseline_anchors():
        marker = (anchor.game, anchor.build, anchor.field_key)
        if marker in existing:
            continue
        session.add(
            FieldVerification(
                save_import_id=None,
                game=anchor.game,
                build=anchor.build,
                build_number=anchor.build_number,
                field_key=anchor.field_key,
                verification_state=FieldStatus.VERIFIED.value,
                verification_source=anchor.source,
                evidence_ref=anchor.evidence_ref,
                inherited_from_build=None,
                field_signature=anchor.field_signature,
                note=anchor.note,
                updated_at=now,
            )
        )
        existing.add(marker)
        changed = True
    if changed:
        session.flush()
    return load_anchors(session)


def write_import_verifications(
    session: Session,
    *,
    save_import_id: str,
    game: str,
    build: str,
    build_number: int,
    rows: Iterable[VerificationLedgerRow],
) -> int:
    """Replace the per-import provenance rows for one import."""
    session.execute(
        delete(FieldVerification).where(
            FieldVerification.save_import_id == save_import_id
        )
    )
    now = _utcnow()
    materialized = list(rows)
    session.add_all(
        [
            FieldVerification(
                save_import_id=save_import_id,
                game=game,
                build=build,
                build_number=build_number,
                field_key=row.field_key,
                verification_state=row.verification_state,
                verification_source=row.verification_source,
                evidence_ref=row.evidence_ref,
                inherited_from_build=row.inherited_from_build,
                field_signature=row.field_signature,
                note=row.note,
                updated_at=now,
            )
            for row in materialized
        ]
    )
    return len(materialized)


def backfill_existing_imports(session: Session) -> dict[str, int]:
    """Seed anchors and resolve provenance for imports that predate the ledger.

    Existing 27.1.1 manual evidence notes stay untouched; only rows whose
    status changes (for example 27.2.0 user overrides) get an appended note.
    Imports that already have provenance rows are skipped (idempotent).
    """
    anchors = ensure_baseline_anchors(session)
    stats = {"imports": 0, "anchors": len(anchors), "upgraded_rows": 0, "ledger_rows": 0}
    imports = session.scalars(
        select(SaveImport)
        .where(SaveImport.status == "ready")
        .order_by(SaveImport.build_number, SaveImport.id)
    ).all()
    for imp in imports:
        already = session.scalar(
            select(func.count())
            .select_from(FieldVerification)
            .where(FieldVerification.save_import_id == imp.id)
        )
        if already:
            continue
        quality_rows = session.scalars(
            select(FieldQuality).where(
                FieldQuality.save_import_id == imp.id,
                FieldQuality.entity_uid == "*",
            )
        ).all()
        entries: list[tuple[FieldQuality, FieldSpec]] = []
        evidence: list[FieldEvidence] = []
        for row in quality_rows:
            try:
                entity = EntityType(row.entity_type)
            except ValueError:
                continue
            spec = SPEC_BY_KEY.get((entity, row.field_name))
            if spec is None:
                continue
            entries.append((row, spec))
            evidence.append(
                FieldEvidence(
                    entity=spec.entity,
                    field_name=spec.field,
                    status=FieldStatus(row.status),
                    present=0,
                    total=0,
                    note=row.note,
                )
            )
        if not entries:
            continue
        game = imp.game_version or ""
        build = imp.build or ""
        build_number = int(imp.build_number or 0)
        resolved, ledger = resolve_field_verifications(
            evidence,
            game=game,
            build=build,
            build_number=build_number,
            anchors=anchors,
        )
        exact = {
            anchor.field_key: anchor
            for anchor in anchors
            if anchor.game == game and anchor.build == build and anchor.source in INHERITABLE_SOURCES
        }
        adjusted: list[VerificationLedgerRow] = []
        for (row, spec), item, entry in zip(entries, resolved, ledger):
            if row.status == FieldStatus.VERIFIED.value and entry.verification_source == SOURCE_FMSAVE:
                anchor = exact.get(spec.full_name)
                if anchor is not None and anchor.field_signature == entry.field_signature:
                    entry = replace(
                        entry,
                        verification_source=anchor.source,
                        evidence_ref=anchor.evidence_ref,
                    )
            adjusted.append(entry)
            new_status = item.status.value
            if row.status != new_status:
                row.status = new_status
                note = item.note or None
                row.note = note[:1000] if note else None
                stats["upgraded_rows"] += 1
        stats["ledger_rows"] += write_import_verifications(
            session,
            save_import_id=imp.id,
            game=game,
            build=build,
            build_number=build_number,
            rows=adjusted,
        )
        counts = {
            status.value: 0 for status in FieldStatus
        }
        for status, count in session.execute(
            select(FieldQuality.status, func.count())
            .where(FieldQuality.save_import_id == imp.id)
            .group_by(FieldQuality.status)
        ).all():
            counts[str(status)] = int(count)
        imp.quality_json = counts
        stats["imports"] += 1
    session.flush()
    return stats


__all__ = [
    "ANCHOR_ADAPTER_VERSION",
    "INHERITABLE_SOURCES",
    "SIGNATURE_CHANGED_HINT",
    "SOURCE_FMSAVE",
    "SOURCE_INHERITED",
    "SOURCE_LABELS",
    "SOURCE_MANUAL",
    "SOURCE_USER_OVERRIDE",
    "USER_OVERRIDES",
    "USER_OVERRIDE_NOTE",
    "USER_OVERRIDE_REFERENCE",
    "VERIFICATION_SOURCES",
    "UserOverride",
    "VerificationAnchor",
    "VerificationLedgerRow",
    "backfill_existing_imports",
    "baseline_anchors",
    "build_number_from_string",
    "compute_field_signature",
    "ensure_baseline_anchors",
    "field_type_unit",
    "load_anchors",
    "resolve_field_verifications",
    "signature_payload",
    "source_label",
    "write_import_verifications",
]
