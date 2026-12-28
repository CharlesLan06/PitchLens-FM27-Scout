"""fmsave adapter: the only production module allowed to import fmsave.

The adapter converts fmsave records into plain, JSON-compatible dictionaries.
No fmsave object escapes this module; the import service validates the
dictionaries into Pydantic schemas.

Memory note: fmsave caches decoded tables on the ``Save`` object, so clubs stay
resident while players are decoded.  The adapter therefore never builds a second
full list of its own; callers consume generators and write chunk by chunk.
"""

from __future__ import annotations

import warnings as warnings_module
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path
from typing import Any, Iterator

import fmsave

from ..schemas.enums import EntityType, FieldStatus, PositionGroup
from ..schemas.player import (
    ATTRIBUTE_GROUPS,
    ATTRIBUTE_NAMES,
    HOT_ATTRIBUTES,
    POSITION_CODES,
    POSITION_GROUP_OF,
    empty_ratings,
)
from .errors import SectionDecodeError, UnsupportedSaveVersionError
from .mapping import (
    CLUB_FIELD_SPECS,
    NATION_FIELD_SPECS,
    NOT_APPLICABLE_FIELDS,
    PLAYER_FIELD_SPECS,
    SPEC_BY_KEY,
    FieldSpec,
)
from .version_detector import VersionInfo, detect_save_version

ADAPTER_VERSION = "2a.1"
FMSAVE_VERSION = getattr(fmsave, "__version__", "unknown")

#: Cap on retained non-fatal parser warnings to avoid pathological saves.
MAX_RETAINED_WARNINGS = 100


@dataclass
class CoverageTracker:
    """Present/total counters used to derive aggregate field-quality rows."""

    record_counts: dict[EntityType, int] = field(default_factory=dict)
    present: dict[tuple[EntityType, str], int] = field(default_factory=dict)

    def add_record(self, entity: EntityType) -> None:
        self.record_counts[entity] = self.record_counts.get(entity, 0) + 1

    def observe(self, entity: EntityType, field_name: str, present: bool) -> None:
        key = (entity, field_name)
        if present:
            self.present[key] = self.present.get(key, 0) + 1

    def total(self, entity: EntityType, field_name: str) -> int:
        return self.record_counts.get(entity, 0)

    def count(self, entity: EntityType, field_name: str) -> int:
        return self.present.get((entity, field_name), 0)


@dataclass(frozen=True)
class FieldEvidence:
    """One aggregate field-quality conclusion before persistence."""

    entity: EntityType
    field_name: str
    status: FieldStatus
    present: int
    total: int
    note: str | None


class FmSaveAdapter:
    """Read-only wrapper around one fmsave save."""

    def __init__(
        self,
        save: fmsave.Save,
        *,
        path: Path,
        version: VersionInfo,
        open_warnings: tuple[str, ...] = (),
    ) -> None:
        self._save = save
        self.path = path
        self.version = version
        self.fmsave_version = FMSAVE_VERSION
        self.adapter_version = ADAPTER_VERSION
        self.coverage = CoverageTracker()
        self.section_errors: dict[str, str] = {}
        self.warnings: list[str] = list(open_warnings)[:MAX_RETAINED_WARNINGS]
        self._warned: set[str] = set(self.warnings)
        self._nation_by_id: dict[int, int | None] = {}
        self._closed = False

    # -- lifecycle ---------------------------------------------------------

    @classmethod
    def open(cls, path: str | Path) -> "FmSaveAdapter":
        """Open a save read-only and enforce the build support policy."""
        save_path = Path(path)
        captured: list[str] = []
        try:
            with warnings_module.catch_warnings(record=True) as caught:
                warnings_module.simplefilter("always")
                save = fmsave.open(str(save_path))
                warnings_module.simplefilter("default")
        except fmsave.UnsupportedGameError as exc:
            raise UnsupportedSaveVersionError(str(exc)) from exc
        except (fmsave.NotAFmSaveError, fmsave.CorruptSaveError) as exc:
            raise SectionDecodeError("open", f"{type(exc).__name__}: {exc}") from exc
        except fmsave.SaveChangedError as exc:
            raise SectionDecodeError(
                "open", f"save changed while opening: {exc}"
            ) from exc

        for entry in caught:
            captured.append(f"{entry.category.__name__}: {entry.message}")

        try:
            version = detect_save_version(save, open_warnings=tuple(captured))
        except Exception:
            save.close()
            raise

        if not version.is_supported and not version.is_experimental:
            save.close()
            raise UnsupportedSaveVersionError(
                f"{version.game} build {version.build or 'unknown'} is not supported",
                game=version.game,
                build=version.build,
            )

        return cls(save, path=save_path, version=version, open_warnings=tuple(captured))

    def close(self) -> None:
        if not self._closed:
            self._closed = True
            self._save.close()

    def __enter__(self) -> "FmSaveAdapter":
        return self

    def __exit__(self, *exc_info: object) -> None:
        self.close()

    # -- readers -----------------------------------------------------------

    def _read_section(self, section: str, reader: Any) -> Any:
        """Call an fmsave reader, capturing warnings and mapping errors."""
        captured: list[str] = []
        try:
            with warnings_module.catch_warnings(record=True) as caught:
                warnings_module.simplefilter("always")
                result = reader()
                warnings_module.simplefilter("default")
        except fmsave.SaveClosedError as exc:
            raise SectionDecodeError(section, f"save is closed: {exc}") from exc
        except fmsave.SaveChangedError as exc:
            self.section_errors[section] = f"SaveChangedError: {exc}"
            raise SectionDecodeError(section, f"save changed on disk: {exc}") from exc
        except fmsave.FmsaveError as exc:
            self.section_errors[section] = f"{type(exc).__name__}: {exc}"
            raise SectionDecodeError(section, f"{type(exc).__name__}: {exc}") from exc

        for entry in caught:
            captured.append(f"{entry.category.__name__}: {entry.message}")
        self._append_warnings(captured)
        return result

    def _append_warnings(self, messages: list[str]) -> None:
        for message in messages:
            if message in self._warned:
                continue
            if len(self.warnings) >= MAX_RETAINED_WARNINGS:
                break
            self._warned.add(message)
            self.warnings.append(message)

    def iter_nations(self) -> Iterator[dict[str, Any]]:
        """Yield normalized nation records.  Must run before players for names."""
        table = self._read_section("nations", self._save.nations)
        for nation in table:
            self.coverage.add_record(EntityType.NATION)
            normalized = {
                "nation_id": _as_int(nation.nation_id),
                "database_id": _as_int(nation.database_id),
                "name": None,
            }
            if normalized["nation_id"] is None:
                # The schema requires a nation id; skip malformed rows.
                continue
            self._nation_by_id[normalized["nation_id"]] = normalized["database_id"]
            for spec in NATION_FIELD_SPECS:
                self.coverage.observe(
                    EntityType.NATION, spec.field, _dict_present(normalized, spec.field)
                )
            yield normalized

    def iter_clubs(self) -> Iterator[dict[str, Any]]:
        """Yield normalized club records."""
        table = self._read_section("clubs", self._save.clubs)
        for club in table:
            self.coverage.add_record(EntityType.CLUB)
            normalized = {
                "club_uid": _as_int(club.uid),
                "unique_id": _as_int(club.unique_id),
                "name": _clean_text(club.name),
                "short_name": _clean_text(club.short_name),
                "nation_id": _as_int(club.nation_id),
                "fa_nation_id": _as_int(club.fa_nation_id),
                "city_id": _as_int(club.city_id),
                "reputation": _as_int(club.reputation),
                "last_league_position": _as_int(club.last_league_position),
                "parent_club_uid": _as_int(club.parent_club_uid),
                "parent_club_name": _clean_text(club.parent_club_name),
                "teams": [
                    {
                        "team_id": _as_int(team.team_id),
                        "slot": _as_int(team.slot),
                        "club_uid": _as_int(team.club_uid),
                        "is_affiliate": (
                            None if team.is_affiliate is None else bool(team.is_affiliate)
                        ),
                    }
                    for team in (club.teams or ())
                ],
                "gender": _coded(club.gender),
            }
            if normalized["club_uid"] is None:
                continue
            for spec in CLUB_FIELD_SPECS:
                # ``Club.uid`` is exposed as ``club_uid`` in the normalized row.
                key = "club_uid" if spec.field == "uid" else spec.field
                self.coverage.observe(
                    EntityType.CLUB, spec.field, _dict_present(normalized, key)
                )
            yield normalized

    def player_count_hint(self) -> int | None:
        """Best-effort player count for progress reporting.

        fmsave exposes players as a fully decoded list, so asking for the length
        does not add a second decode: the list is cached by fmsave and
        :meth:`iter_players` reads the same cached table.  Returns ``None`` when
        the section is unavailable; callers must treat progress as indeterminate.
        """
        try:
            table = self._read_section("players", self._save.players)
        except SectionDecodeError:
            return None
        try:
            return len(table)
        except TypeError:  # pragma: no cover - defensive for generator-like tables
            return None

    def iter_players(self) -> Iterator[dict[str, Any]]:
        """Yield normalized player records without retaining a normalized list."""
        table = self._read_section("players", self._save.players)
        for player in table:
            self.coverage.add_record(EntityType.PLAYER)
            normalized = self._normalize_player(player)
            if normalized is None:
                continue
            yield normalized

    # -- normalization -----------------------------------------------------

    def _normalize_player(self, player: Any) -> dict[str, Any] | None:
        player_uid = _as_int(player.uid)
        if player_uid is None:
            return None

        attributes = getattr(player, "attributes", None)
        attribute_groups: dict[str, dict[str, int | None]] = {
            group: {
                name: _attr_value(attributes, name) for name in names
            }
            for group, names in ATTRIBUTE_GROUPS.items()
        }

        positions = getattr(player, "positions", None)
        ratings: dict[str, int | None] = {}
        for code in POSITION_CODES:
            value = getattr(positions, code.lower(), None) if positions is not None else None
            ratings[code.lower()] = _bounded(value, 0, 20)

        natural = [
            str(code).upper()
            for code in (getattr(player, "natural_positions", ()) or ())
            if str(code).upper() in POSITION_GROUP_OF
        ]
        accomplished = [
            str(code).upper()
            for code in (getattr(player, "accomplished_positions", ()) or ())
            if str(code).upper() in POSITION_GROUP_OF
        ]
        if not natural:
            best = max(
                (code for code in ratings if ratings[code] is not None),
                key=lambda code: ratings[code] or 0,
                default=None,
            )
            if best is not None and (ratings[best] or 0) >= 15:
                natural = [best.upper()]
        primary = natural[0] if natural else None
        group = (
            POSITION_GROUP_OF.get(primary, PositionGroup.UNKNOWN)
            if primary
            else PositionGroup.UNKNOWN
        )

        ability = getattr(player, "ability", None)
        current = _bounded(getattr(ability, "current", None), 0, 200) if ability is not None else None
        potential = _bounded(getattr(ability, "potential", None), 0, 200) if ability is not None else None
        range_code = _bounded(getattr(ability, "potential_range_code", None), 0, 255) if ability is not None else None

        transfer_value = _as_int(getattr(player, "transfer_value", None))
        value_state = getattr(player, "transfer_value_state", None)
        if value_state is None:
            value_state_text = "ok" if transfer_value is not None else None
        else:
            value_state_text = str(getattr(value_state, "value", value_state)).lower()
        contract = self._normalize_contract(player, transfer_value, value_state_text)

        nation_id = _as_int(getattr(player, "nation_id", None))
        nation = None
        if nation_id is not None:
            nation = {
                "nation_id": nation_id,
                "database_id": self._nation_by_id.get(nation_id),
                "name": None,
            }

        name = _clean_text(
            getattr(player, "name", None)
            or getattr(player, "full_name", None)
            or getattr(player, "common_name", None)
        )
        age = _as_int(getattr(player, "age", None))
        club_uid = _as_int(getattr(player, "club_uid", None))
        club_name = _clean_text(
            getattr(player, "club_name", None)
            or getattr(player, "club_short_name", None)
        )

        data_quality = self._player_quality(
            name=name,
            age=age,
            unique_id=_as_int(getattr(player, "unique_id", None)),
            attribute_groups=attribute_groups,
            ratings=ratings,
            contract=contract,
            current=current,
            potential=potential,
        )

        normalized: dict[str, Any] = {
            "player_uid": player_uid,
            "unique_id": _as_int(getattr(player, "unique_id", None)),
            "name": name,
            "age": age,
            "nation": nation,
            "club_uid": club_uid,
            "club_name": club_name,
            "positions": {
                "natural": natural,
                "accomplished": accomplished,
                "primary_position": primary,
                "group": group.value,
                "ratings": ratings,
            },
            "attributes": attribute_groups,
            "ability": {
                "current": current,
                "potential": potential,
                "potential_range_code": range_code,
                "status": FieldStatus.UNCONFIRMED.value,
            },
            "contract": contract,
            "data_quality": data_quality,
        }
        self._observe_player(normalized)
        return normalized

    def _normalize_contract(
        self,
        player: Any,
        transfer_value: int | None,
        value_state: str | None = None,
    ) -> dict[str, Any] | None:
        contract = getattr(player, "contract", None)
        if contract is None and transfer_value is None:
            return None
        return {
            "wage": _as_int(getattr(contract, "wage", None)) if contract is not None else None,
            "value": transfer_value,
            "value_state": value_state,
            "start": _as_date(getattr(contract, "start", None)) if contract is not None else None,
            "expiry": _as_date(getattr(contract, "end", None)) if contract is not None else None,
            "squad_status": (
                _coded(getattr(contract, "squad_status", None))
                if contract is not None
                else None
            ),
            "kind": _coded(getattr(contract, "kind", None)) if contract is not None else None,
            "on_loan": (
                None
                if contract is None or getattr(contract, "on_loan", None) is None
                else bool(contract.on_loan)
            ),
        }

    def _player_quality(
        self,
        *,
        name: str | None,
        age: int | None,
        unique_id: int | None,
        attribute_groups: dict[str, dict[str, int | None]],
        ratings: dict[str, int | None],
        contract: dict[str, Any] | None,
        current: int | None,
        potential: int | None,
    ) -> dict[str, Any]:
        notes: list[str] = []
        if not self.version.known_build:
            notes.append(
                f"Experimental: fmsave has no verified layout for build "
                f"{self.version.build or 'unknown'}."
            )
        if name is None:
            notes.append("Record has no name (empty-shell player record).")

        identity_status = FieldStatus.VERIFIED
        if name is None or age is None:
            identity_status = FieldStatus.MISSING
        elif unique_id is None:
            identity_status = FieldStatus.UNCONFIRMED

        attribute_missing = any(
            value is None
            for group in attribute_groups.values()
            for value in group.values()
        )
        attributes_status = (
            FieldStatus.MISSING if attribute_missing else FieldStatus.VERIFIED
        )

        positions_missing = any(value is None for value in ratings.values())
        positions_status = (
            FieldStatus.MISSING if positions_missing else FieldStatus.VERIFIED
        )

        if contract is None:
            contract_status = FieldStatus.NOT_APPLICABLE
        else:
            contract_status = FieldStatus.UNCONFIRMED

        if current is not None or potential is not None:
            notes.append(
                "CA/PA are unconfirmed until the separate in-game sampling task."
            )

        return {
            "source_game": self.version.game,
            "source_build": self.version.build,
            "known_build": self.version.known_build,
            "identity_status": identity_status.value,
            "attributes_status": attributes_status.value,
            "ability_status": FieldStatus.UNCONFIRMED.value,
            "contract_status": contract_status.value,
            "positions_status": positions_status.value,
            "notes": notes,
        }

    def _observe_player(self, normalized: dict[str, Any]) -> None:
        entity = EntityType.PLAYER
        observe = self.coverage.observe
        observe(entity, "uid", True)
        observe(entity, "unique_id", normalized["unique_id"] is not None)
        observe(entity, "name", normalized["name"] is not None)
        observe(entity, "age", normalized["age"] is not None)
        observe(entity, "nation_id", normalized["nation"] is not None)
        observe(entity, "club_uid", normalized["club_uid"] is not None)
        observe(entity, "club_name", normalized["club_name"] is not None)
        observe(
            entity,
            "positions",
            any(value is not None for value in normalized["positions"]["ratings"].values()),
        )
        for group, names in ATTRIBUTE_GROUPS.items():
            values = normalized["attributes"][group]
            for name in names:
                observe(entity, f"attributes.{name}", values[name] is not None)

        ability = normalized["ability"]
        observe(entity, "ability.current", ability["current"] is not None)
        observe(entity, "ability.potential", ability["potential"] is not None)
        observe(
            entity,
            "ability.potential_range_code",
            ability["potential_range_code"] is not None,
        )

        contract = normalized["contract"] or {}
        observe(entity, "contract.wage", contract.get("wage") is not None)
        observe(entity, "contract.value", contract.get("value") is not None)
        observe(entity, "contract.start", contract.get("start") is not None)
        observe(entity, "contract.end", contract.get("expiry") is not None)
        observe(entity, "contract.squad_status", contract.get("squad_status") is not None)
        observe(entity, "contract.kind", contract.get("kind") is not None)
        observe(entity, "contract.on_loan", contract.get("on_loan") is not None)

    # -- quality rows ------------------------------------------------------

    def aggregate_field_evidence(self) -> list[FieldEvidence]:
        """Turn coverage counters into one evidence row per canonical field."""
        evidence: list[FieldEvidence] = []
        for entity, specs in (
            (EntityType.PLAYER, PLAYER_FIELD_SPECS),
            (EntityType.CLUB, CLUB_FIELD_SPECS),
            (EntityType.NATION, NATION_FIELD_SPECS),
        ):
            total = self.coverage.total(entity, "")
            for spec in specs:
                present = self.coverage.count(entity, spec.field)
                evidence.append(self._evidence_for(spec, present, total))
        return evidence

    def _evidence_for(self, spec: FieldSpec, present: int, total: int) -> FieldEvidence:
        qualified = spec.full_name
        if spec.field in NOT_APPLICABLE_FIELDS and present == 0:
            return FieldEvidence(
                spec.entity,
                spec.field,
                FieldStatus.NOT_APPLICABLE,
                present,
                total,
                NOT_APPLICABLE_FIELDS[spec.field],
            )
        if total == 0:
            return FieldEvidence(
                spec.entity,
                spec.field,
                FieldStatus.MISSING,
                present,
                total,
                "No records were decoded for this section.",
            )
        if present == 0:
            return FieldEvidence(
                spec.entity,
                spec.field,
                FieldStatus.MISSING,
                present,
                total,
                f"No values observed for {qualified} in {total} records.",
            )
        status = spec.registry_status()
        rate = present / total if total else 0.0
        note = (
            f"present {present}/{total} ({rate:.2%}); "
            f"fmsave registry: {status.value}"
        )
        if present < total:
            note += "; partially present"
        return FieldEvidence(spec.entity, spec.field, status, present, total, note)

    def section_evidence(self) -> list[FieldEvidence]:
        """One row per section that failed to decode."""
        rows: list[FieldEvidence] = []
        for section, error in sorted(self.section_errors.items()):
            rows.append(
                FieldEvidence(
                    EntityType.SECTION,
                    section,
                    FieldStatus.MISSING,
                    0,
                    0,
                    error[:1000],
                )
            )
        return rows


# ---------------------------------------------------------------------------
# Small conversion helpers
# ---------------------------------------------------------------------------


def _as_int(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _bounded(value: Any, minimum: int, maximum: int) -> int | None:
    """Return an int inside the schema range, or None for sentinels/outliers.

    fmsave surfaces some engine sentinels as negative integers (for example
    ``-8`` for a missing potential range code).  The data contract uses null for
    "no value", never a sentinel, so those values are normalized to None.
    """
    number = _as_int(value)
    if number is None or not minimum <= number <= maximum:
        return None
    return number


def _as_date(value: Any) -> date | None:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return None


def _clean_text(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _coded(value: Any) -> dict[str, Any] | None:
    if value is None:
        return None
    label = getattr(value, "label", None)
    raw = getattr(value, "raw", None)
    if raw is None and isinstance(value, int) and not isinstance(value, bool):
        raw = value
    label_text: str | None = None
    if label is not None:
        label_text = str(getattr(label, "name", label)).lower()
    if label_text is None and raw is None:
        return None
    return {"label": label_text, "raw": _as_int(raw)}


def _attr_value(attributes: Any, name: str) -> int | None:
    if attributes is None:
        return None
    return _bounded(getattr(attributes, name, None), 0, 20)


def _dict_present(mapping: dict[str, Any], key: str) -> bool:
    value = mapping.get(key)
    if value is None:
        return False
    if isinstance(value, (list, tuple, dict, str)):
        return len(value) > 0
    return True
