"""External nation-name mapping.

Why this exists
---------------
fmsave does not read national team names from the game installation: the save
format itself does not carry a human-readable ``nation.name``.  PitchLens must
therefore stay honest and report ``nation.name`` as ``missing`` unless the user
supplies an external map.  This service loads that map and answers lookups by
Football Manager database id (``nations.database_id``), never by fmsave row id.

The CSV format is::

    nation_database_id,name
    5,England
    6,Scotland

Blank names are treated as "not mapped"; they are not an error.  Duplicate ids
are an error because silently picking one would make imports non-deterministic.
"""

from __future__ import annotations

import csv
from collections.abc import Mapping
from pathlib import Path

REQUIRED_COLUMNS = ("nation_database_id", "name")
MAX_NAME_LENGTH = 128


class NationNameResolver:
    """Read-only lookup from FM database id to a human-readable nation name."""

    def __init__(
        self,
        mapping: Mapping[int, str],
        *,
        source: str = "external_map",
        path: Path | None = None,
    ) -> None:
        self._mapping = dict(mapping)
        self.source = source
        self.path = path

    @classmethod
    def empty(cls) -> "NationNameResolver":
        """An explicitly configured but empty map.

        Imports with this resolver mark every nation name ``unconfirmed`` with
        ``missing in map`` instead of the plain ``missing`` used when no map was
        supplied at all.
        """
        return cls({})

    @classmethod
    def from_csv(cls, path: str | Path) -> "NationNameResolver":
        resolved = Path(path).expanduser()
        if not resolved.is_file():
            raise ValueError(f"nation name map does not exist: {resolved}")
        mapping: dict[int, str] = {}
        seen_lines: dict[int, int] = {}
        with resolved.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            fieldnames = [name.strip() for name in (reader.fieldnames or [])]
            missing = [name for name in REQUIRED_COLUMNS if name not in fieldnames]
            if missing:
                raise ValueError(
                    "nation name map is missing column(s): "
                    + ", ".join(missing)
                    + " (expected: nation_database_id,name)"
                )
            reader.fieldnames = fieldnames
            for line_number, row in enumerate(reader, start=2):
                raw_id = (row.get("nation_database_id") or "").strip()
                name = (row.get("name") or "").strip()
                if not raw_id:
                    raise ValueError(
                        f"nation name map line {line_number}: empty nation_database_id"
                    )
                try:
                    database_id = int(raw_id)
                except ValueError as exc:
                    raise ValueError(
                        f"nation name map line {line_number}: "
                        f"invalid nation_database_id {raw_id!r}"
                    ) from exc
                if database_id < 0:
                    raise ValueError(
                        f"nation name map line {line_number}: "
                        "nation_database_id must be non-negative"
                    )
                if not name:
                    continue
                if len(name) > MAX_NAME_LENGTH:
                    raise ValueError(
                        f"nation name map line {line_number}: name is longer than "
                        f"{MAX_NAME_LENGTH} characters"
                    )
                if database_id in mapping:
                    raise ValueError(
                        f"nation name map line {line_number}: duplicate "
                        f"nation_database_id {database_id} "
                        f"(first seen on line {seen_lines[database_id]})"
                    )
                mapping[database_id] = name
                seen_lines[database_id] = line_number
        return cls(mapping, path=resolved)

    def resolve(self, database_id: int | None) -> str | None:
        if database_id is None:
            return None
        return self._mapping.get(int(database_id))

    def __len__(self) -> int:
        return len(self._mapping)

    def __bool__(self) -> bool:
        return bool(self._mapping)

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"NationNameResolver({len(self._mapping)} entries, source={self.source!r})"


__all__ = ["REQUIRED_COLUMNS", "NationNameResolver"]
