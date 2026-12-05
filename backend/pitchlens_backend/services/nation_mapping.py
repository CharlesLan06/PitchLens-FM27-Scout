"""Shared nation-name evidence generation for real imports and demo seeds.

Both the production import service and the desktop demo seed call this helper so
the two paths produce identical field-quality rows.  The map lookup itself stays
in :class:`NationNameResolver`; no names are hard-coded here.

Two rules keep the evidence honest:

* a nation that is missing from the map but *does* have players in this save is
  ``unconfirmed`` -- the UI must keep showing ``#<nation_id>`` rather than
  inventing a name;
* a nation that is missing from the map and has *no* players in this save is a
  historical/deprecated entry, not a gap in the data, so it is
  ``not_applicable`` and the aggregate row is judged against the applicable
  nations only.
"""

from __future__ import annotations

from collections.abc import Collection, Iterable
from typing import Any

from ..schemas.enums import FieldStatus
from .nation_name_resolver import NationNameResolver

MAP_NOTE = "source: external_map"
MISSING_NOTE = "source: external_map, missing in map"
HISTORICAL_NOTE = "historical/deprecated entry; no players in save; ignored"


def nation_name_quality_rows(
    nations: Iterable[tuple[int, int | None]],
    resolver: NationNameResolver,
    *,
    nations_with_players: Collection[int] | None = None,
) -> list[dict[str, Any]]:
    """Build per-nation ``name`` rows plus one aggregate row.

    The per-nation rows are the entity×field evidence used by the profile/detail
    path; the aggregate row is what the 86-row registry overview shows.

    When ``nations_with_players`` is given, an unmapped nation without players is
    reported as ``not_applicable`` (historical entry) instead of ``unconfirmed``,
    and the aggregate row is ``verified`` as soon as every *applicable* nation
    resolved.  Passing ``None`` keeps the legacy behaviour (every unmapped
    nation is ``unconfirmed``), which is what callers that have no player
    information can honestly claim.
    """
    rows: list[dict[str, Any]] = []
    resolved = 0
    applicable = 0
    ignored = 0
    total = 0
    for nation_id, database_id in nations:
        total += 1
        name = resolver.resolve(database_id)
        if name is not None:
            resolved += 1
            applicable += 1
            status = FieldStatus.VERIFIED
            note = MAP_NOTE
        elif nations_with_players is not None and nation_id not in nations_with_players:
            ignored += 1
            status = FieldStatus.NOT_APPLICABLE
            note = HISTORICAL_NOTE
        else:
            applicable += 1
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
    all_named = applicable > 0 and resolved == applicable
    if all_named:
        status = FieldStatus.VERIFIED
    else:
        status = FieldStatus.UNCONFIRMED
    if ignored:
        note = (
            f"source: external_map; {resolved}/{applicable} active nations named; "
            f"{ignored} historical entries N/A"
        )
    elif nations_with_players is not None:
        note = f"source: external_map; {resolved}/{applicable} active nations named"
    elif total and resolved == total:
        note = f"source: external_map ({resolved}/{total} resolved)"
    else:
        note = f"source: external_map ({resolved}/{applicable} resolved)"
    rows.append(
        {
            "entity_uid": "*",
            "field_name": "name",
            "status": status.value,
            "note": note,
        }
    )
    return rows


__all__ = ["HISTORICAL_NOTE", "MAP_NOTE", "MISSING_NOTE", "nation_name_quality_rows"]
