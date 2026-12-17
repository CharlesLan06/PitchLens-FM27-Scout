"""Save/import persistence."""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy import and_

from ..database.models import (
    Club,
    FieldQuality,
    FieldVerification,
    Nation,
    Player,
    SaveImport,
    SavePlayerSnapshot,
)
from ..schemas.enums import ImportStatus
from ..schemas.imports import SaveImportSchema
from ..services.import_service import (
    CancelCheck,
    ImportConfig,
    ImportService,
    ProgressCallback,
)
from ..services.nation_name_resolver import NationNameResolver
from ..services.field_verification import SIGNATURE_CHANGED_HINT, source_label
from .base import Repository
from .errors import ConflictError, RecordNotFoundError

READY = ImportStatus.READY.value


class SaveRepository(Repository):
    """Read access to imported saves plus the single write entry point (import)."""

    def __init__(
        self,
        session_factory: Any,
        write_lock: threading.RLock | None = None,
    ) -> None:
        super().__init__(session_factory, write_lock)
        self._service = ImportService(session_factory)

    # -- write -------------------------------------------------------------

    def import_save(
        self,
        path: str | Path,
        *,
        progress: ProgressCallback | None = None,
        cancel_check: CancelCheck | None = None,
        nation_names: NationNameResolver | None = None,
        config: ImportConfig | None = None,
    ) -> SaveImportSchema:
        """Import a save file through the Task 2A import service."""
        service = ImportService(
            self._session_factory,
            config=config or ImportConfig(),
            progress=progress,
            cancel_check=cancel_check,
            nation_names=nation_names,
        )
        return service.import_save(path)

    def delete_import(self, import_id: str) -> dict[str, Any]:
        """Delete an imported dataset, never the original save file.

        Snapshots and quality rows belong to one import and are deleted first.
        Directory rows (players, clubs, nations) are removed only when no
        snapshot from another import still references them.  User-authored
        shortlist memberships and comparison presets are deliberately kept:
        their import/player references are loose by design and can be reused
        when a matching id appears again.
        """
        with self.write() as session:
            row = session.get(SaveImport, import_id)
            if row is None:
                raise RecordNotFoundError(
                    f"import not found: {import_id}", resource="import"
                )
            if row.status == ImportStatus.RUNNING.value:
                raise ConflictError("cannot delete an import while it is running")
            total_imports = int(
                session.scalar(select(func.count()).select_from(SaveImport)) or 0
            )
            if total_imports <= 1:
                raise ConflictError("cannot delete the last import")

            removed_snapshots = int(
                session.scalar(
                    select(func.count())
                    .select_from(SavePlayerSnapshot)
                    .where(SavePlayerSnapshot.save_import_id == import_id)
                )
                or 0
            )
            removed_quality = int(
                session.scalar(
                    select(func.count())
                    .select_from(FieldQuality)
                    .where(FieldQuality.save_import_id == import_id)
                )
                or 0
            )
            session.execute(
                delete(SavePlayerSnapshot).where(
                    SavePlayerSnapshot.save_import_id == import_id
                )
            )
            session.execute(
                delete(FieldQuality).where(FieldQuality.save_import_id == import_id)
            )
            session.delete(row)
            session.flush()

            # These rows cannot survive without a snapshot.  Shared identities
            # remain intact for the other imports that still reference them.
            removed_players = int(
                session.execute(
                    delete(Player).where(
                        ~select(SavePlayerSnapshot.id)
                        .where(SavePlayerSnapshot.player_uid == Player.player_uid)
                        .exists()
                    )
                ).rowcount
                or 0
            )
            removed_clubs = int(
                session.execute(
                    delete(Club).where(
                        ~select(SavePlayerSnapshot.id)
                        .where(SavePlayerSnapshot.club_uid == Club.club_uid)
                        .exists()
                    )
                ).rowcount
                or 0
            )
            removed_nations = int(
                session.execute(
                    delete(Nation).where(
                        ~select(SavePlayerSnapshot.id)
                        .where(SavePlayerSnapshot.nation_id == Nation.nation_id)
                        .exists()
                    )
                ).rowcount
                or 0
            )
        return {
            "import_id": import_id,
            "deleted": True,
            "removed": {
                "players": removed_players,
                "clubs": removed_clubs,
                "nations": removed_nations,
                "snapshots": removed_snapshots,
                "field_quality_rows": removed_quality,
            },
            "preserved": ["shortlist_members", "comparison_presets"],
        }

    # -- read --------------------------------------------------------------

    def list_imports(self, limit: int = 50) -> list[SaveImportSchema]:
        with self.read() as session:
            rows = session.scalars(
                select(SaveImport).order_by(SaveImport.started_at.desc()).limit(limit)
            ).all()
            return [self._schema(row) for row in rows]

    def get(self, import_id: str) -> SaveImportSchema | None:
        with self.read() as session:
            row = session.get(SaveImport, import_id)
            return None if row is None else self._schema(row)

    def require(self, import_id: str) -> SaveImportSchema:
        found = self.get(import_id)
        if found is None:
            raise RecordNotFoundError(f"import not found: {import_id}", resource="import")
        return found

    def latest_ready(self) -> SaveImportSchema | None:
        with self.read() as session:
            row = session.scalars(
                select(SaveImport)
                .where(SaveImport.status == READY)
                .order_by(SaveImport.completed_at.desc(), SaveImport.started_at.desc())
                .limit(1)
            ).first()
            return None if row is None else self._schema(row)

    def resolve(self, import_id: str | None) -> SaveImportSchema:
        """Return the requested import, or the latest ready one when omitted."""
        if import_id:
            return self.require(import_id)
        latest = self.latest_ready()
        if latest is None:
            raise RecordNotFoundError(
                "no imported save is available; run save.import first",
                resource="save",
            )
        return latest

    def resolve_ready(self, import_id: str) -> SaveImportSchema:
        found = self.require(import_id)
        if found.status is not ImportStatus.READY:
            raise RecordNotFoundError(
                f"import {import_id} is not ready (status={found.status.value})",
                resource="import",
            )
        return found

    def dataset_stats(self, import_id: str) -> dict[str, Any]:
        """Dataset-level statistics for ``save.summary``."""
        summary = self.require(import_id)
        with self.read() as session:
            snapshot_quality = {
                str(status): int(count)
                for status, count in session.execute(
                    select(
                        SavePlayerSnapshot.quality_status,
                        func.count(SavePlayerSnapshot.id),
                    )
                    .where(SavePlayerSnapshot.save_import_id == import_id)
                    .group_by(SavePlayerSnapshot.quality_status)
                )
            }
            field_quality: dict[str, dict[str, int]] = {}
            for entity, status, count in session.execute(
                select(
                    FieldQuality.entity_type,
                    FieldQuality.status,
                    func.count(),
                )
                .where(FieldQuality.save_import_id == import_id)
                .group_by(FieldQuality.entity_type, FieldQuality.status)
            ):
                field_quality.setdefault(str(entity), {})[str(status)] = int(count)
            # The 86-row registry view excludes per-entity evidence rows such as
            # the 251 nation.name rows added by the bundled map.  Keep both so
            # the UI can label the two scopes explicitly.
            registry_quality = {"verified": 0, "unconfirmed": 0, "missing": 0, "not_applicable": 0}
            for status, count in session.execute(
                select(FieldQuality.status, func.count())
                .where(
                    FieldQuality.save_import_id == import_id,
                    FieldQuality.entity_uid == "*",
                )
                .group_by(FieldQuality.status)
            ):
                registry_quality[str(status)] = int(count)
            # Provenance is additional information: it never changes the
            # four-state counts above.  Source distribution covers verified
            # registry rows that carry a verification ledger entry.
            verification_sources: dict[str, int] = {}
            for source, count in session.execute(
                select(FieldVerification.verification_source, func.count())
                .where(
                    FieldVerification.save_import_id == import_id,
                    FieldVerification.verification_state == "verified",
                    FieldVerification.verification_source.is_not(None),
                )
                .group_by(FieldVerification.verification_source)
            ):
                verification_sources[str(source)] = int(count)
            signature_changed_fields = [
                {
                    "field_key": row.field_key,
                    "note": row.note,
                    "evidence_ref": row.evidence_ref,
                }
                for row in session.scalars(
                    select(FieldVerification)
                    .where(
                        FieldVerification.save_import_id == import_id,
                        FieldVerification.verification_state == "unconfirmed",
                        FieldVerification.note.contains(SIGNATURE_CHANGED_HINT),
                    )
                    .order_by(FieldVerification.field_key)
                ).all()
            ]
            age_min, age_avg, age_max = session.execute(
                select(
                    func.min(SavePlayerSnapshot.age),
                    func.avg(SavePlayerSnapshot.age),
                    func.max(SavePlayerSnapshot.age),
                ).where(SavePlayerSnapshot.save_import_id == import_id)
            ).one()
            ca_available, pa_available, ca_avg, pa_avg = session.execute(
                select(
                    func.count(SavePlayerSnapshot.ca),
                    func.count(SavePlayerSnapshot.pa),
                    func.avg(SavePlayerSnapshot.ca),
                    func.avg(SavePlayerSnapshot.pa),
                ).where(SavePlayerSnapshot.save_import_id == import_id)
            ).one()
            nations_total, nations_named = session.execute(
                select(
                    func.count(Nation.nation_id),
                    func.count(Nation.name),
                )
            ).one()
        return {
            "import_id": import_id,
            "counts": summary.counts.model_dump(mode="json"),
            "quality": summary.quality.model_dump(mode="json"),
            "quality_field_registry": registry_quality,
            "verification_sources": verification_sources,
            "verification_source_labels": {
                source: source_label(source) for source in verification_sources
            },
            "signature_changed_fields": signature_changed_fields,
            "snapshot_quality": snapshot_quality,
            "field_quality_by_entity": field_quality,
            "age": {
                "min": age_min,
                "avg": round(float(age_avg), 2) if age_avg is not None else None,
                "max": age_max,
            },
            "ability": {
                "ca_available": int(ca_available or 0),
                "pa_available": int(pa_available or 0),
                "ca_avg": round(float(ca_avg), 2) if ca_avg is not None else None,
                "pa_avg": round(float(pa_avg), 2) if pa_avg is not None else None,
            },
            "nations": {
                "total": int(nations_total or 0),
                "named": int(nations_named or 0),
                "unnamed": int((nations_total or 0) - (nations_named or 0)),
            },
            "timings": summary.timings.model_dump(mode="json"),
            "warnings": list(summary.warnings),
        }

    def quality_fields(
        self,
        import_id: str,
        status: str,
        *,
        limit: int = 10,
        offset: int = 0,
    ) -> dict[str, Any]:
        """Paginated registry-scope rows behind the import quality overview.

        Registry rows use ``entity_uid="*"``.  Per-entity evidence (for example
        251 nation-name mappings) stays in the separate entity×field view and
        is deliberately not mixed into this listing.
        """
        self.require(import_id)
        conditions = (
            FieldQuality.save_import_id == import_id,
            FieldQuality.entity_uid == "*",
            FieldQuality.status == status,
        )
        with self.read() as session:
            total = int(
                session.scalar(
                    select(func.count()).select_from(FieldQuality).where(*conditions)
                )
                or 0
            )
            ledger = and_(
                FieldVerification.save_import_id == FieldQuality.save_import_id,
                FieldVerification.field_key
                == (FieldQuality.entity_type + "." + FieldQuality.field_name),
            )
            rows = session.execute(
                select(FieldQuality, FieldVerification)
                .outerjoin(FieldVerification, ledger)
                .where(*conditions)
                .order_by(
                    FieldQuality.entity_type,
                    FieldQuality.field_name,
                    FieldQuality.entity_uid,
                )
                .limit(limit)
                .offset(offset)
            ).all()
        return {
            "import_id": import_id,
            "scope": "registry",
            "status": status,
            "total": total,
            "limit": limit,
            "offset": offset,
            "items": [
                {
                    "entity_type": quality.entity_type,
                    "field_name": quality.field_name,
                    "status": quality.status,
                    "note": quality.note,
                    "verification_source": (
                        verification.verification_source if verification else None
                    ),
                    "verification_label": source_label(
                        verification.verification_source if verification else None
                    ),
                    "evidence_ref": (
                        verification.evidence_ref if verification else None
                    ),
                    "inherited_from_build": (
                        verification.inherited_from_build if verification else None
                    ),
                    "field_signature": (
                        verification.field_signature if verification else None
                    ),
                }
                for quality, verification in rows
            ],
        }

    def _schema(self, row: SaveImport) -> SaveImportSchema:
        return self._service.schema_from_row(row)
