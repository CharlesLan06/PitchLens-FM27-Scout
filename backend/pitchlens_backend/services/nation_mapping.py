"""Shared nation-name evidence generation for real imports and demo seeds.

Both the production import service and the desktop demo seed call this helper so
the two paths produce identical field-quality rows.  The map lookup itself stays
in :class:`NationNameResolver`; no names are hard-coded here.
"""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from ..schemas.enums import FieldStatus
from .nation_name_resolver import NationNameResolver

MAP_NOTE = "source: external_map"
MISSING_NOTE = "source: external_map, missing in map"


def nation_name_quality_rows(
    nations: Iterable[tuple[int, int | None]],
    resolver: NationNameResolver,
) -> list[dict[str, Any]]:
    """Build per-nation ``name`` rows plus one aggregate row.

    The aggregate row is ``verified`` only when every nation resolved.  The
    per-nation rows are the entity×field evidence used by the profile/detail
    path; the aggregate row is used by the 86-row registry overview.
    """
    rows: list[dict[str, Any]] = []
    resolved = 0
    total = 0
    for nation_id, database_id in nations:
        total += 1
        name = resolver.resolve(database_id)
        if name is not None:
            resolved += 1
            status = FieldStatus.VERIFIED
            note = MAP_NOTE
        else:
            status = FieldStatus.UNCONFIRMED
            note = MISSING_NOTE
        rows.append(
            {
                "entity_uid": str(nation_id),
                "field_name": "name",
                "status": status.value,
                "note": note,
            }
        )
    all_resolved = total > 0 and resolved == total
    rows.append(
        {
            "entity_uid": "*",
            "field_name": "name",
            "status": (
                FieldStatus.VERIFIED.value
                if all_resolved
                else FieldStatus.UNCONFIRMED.value
            ),
            "note": f"source: external_map ({resolved}/{total} resolved)",
        }
    )
    return rows


__all__ = ["MAP_NOTE", "MISSING_NOTE", "nation_name_quality_rows"]
