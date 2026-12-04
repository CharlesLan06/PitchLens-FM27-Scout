"""PitchLens FM27 parser proof of concept (Task 1.2/1.3/1.4).

This is a research harness, not production code. It answers one question: can ``fmsave`` be
the formal FM27 parser for PitchLens v1?

What it does, in order:
  1. Takes a user-selected save path.
  2. Hashes it, copies it to a private temp directory, and hashes the copy. The original is
     never opened for writing, never renamed, never deleted (PitchLens PL-DEC-010).
  3. Detects game/build/edition from the copy via fmsave's save metadata.
  4. Reads clubs, nations, players, contracts and suspensions, measuring time and memory.
  5. Flattens the records into a PitchLens-shaped row and exports JSON + CSV.
  6. Counts per-field presence, per-attribute success, missing and unverified fields, and
     records every warning/error fmsave raised.
  7. Re-hashes the original to prove it was not modified.

Every report carries an explicit ``test_class``: ``real`` (a real FM27 save) or
``simulated`` (synthetic fixture). The POC never upgrades the label on its own.

Usage:
    python fm27_poc.py SAVE --test-class real --out results/run-1
    python fm27_poc.py SAVE --test-class simulated --strict
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import platform
import shutil
import sys
import tempfile
import time
import tracemalloc
import warnings
from dataclasses import asdict, is_dataclass
from datetime import date, datetime, time as time_of_day
from enum import Enum
from pathlib import Path
from typing import Any

try:
    import fmsave
except ImportError:  # pragma: no cover - the venv installs it
    sys.exit("fmsave is not installed; run: python -m pip install fmsave==0.17.0")

try:
    import psutil  # type: ignore[import-not-found]
except ImportError:  # psutil is optional, memory reporting degrades to tracemalloc only
    psutil = None  # type: ignore[assignment]

SCHEMA_ID = "pitchlens.fm27_poc.report/1"

# ---------------------------------------------------------------------------
# PitchLens standard player field specification
# ---------------------------------------------------------------------------
# path: dot path in the exported player row (attributes are flattened at the top level)
# fmsave: (record class, field name) the value comes from, used for fmsave's own status
# kind: identity | ability | position | attribute | personality | contract | context
PLAYER_FIELD_SPEC: list[dict[str, str]] = [
    {"path": "uid", "fmsave_class": "Player", "fmsave_field": "uid", "kind": "identity"},
    {"path": "unique_id", "fmsave_class": "Player", "fmsave_field": "unique_id", "kind": "identity"},
    {"path": "name", "fmsave_class": "Player", "fmsave_field": "name", "kind": "identity"},
    {"path": "first_name", "fmsave_class": "Player", "fmsave_field": "first_name", "kind": "identity"},
    {"path": "last_name", "fmsave_class": "Player", "fmsave_field": "last_name", "kind": "identity"},
    {"path": "common_name", "fmsave_class": "Player", "fmsave_field": "common_name", "kind": "identity"},
    {"path": "full_name", "fmsave_class": "Player", "fmsave_field": "full_name", "kind": "identity"},
    {"path": "legal_name", "fmsave_class": "Player", "fmsave_field": "legal_name", "kind": "identity"},
    {"path": "birth_date", "fmsave_class": "Player", "fmsave_field": "birth_date", "kind": "identity"},
    {"path": "age", "fmsave_class": "Player", "fmsave_field": "age", "kind": "identity"},
    {"path": "nation_id", "fmsave_class": "Player", "fmsave_field": "nation_id", "kind": "identity"},
    {"path": "nation_database_id", "fmsave_class": "Nation", "fmsave_field": "database_id", "kind": "identity"},
    {"path": "second_nation_ids", "fmsave_class": "Player", "fmsave_field": "second_nation_ids", "kind": "identity"},
    {"path": "height_cm", "fmsave_class": "Player", "fmsave_field": "height_cm", "kind": "identity"},
    {"path": "club_uid", "fmsave_class": "Player", "fmsave_field": "club_uid", "kind": "context"},
    {"path": "club_name", "fmsave_class": "Player", "fmsave_field": "club_name", "kind": "context"},
    {"path": "club_short_name", "fmsave_class": "Player", "fmsave_field": "club_short_name", "kind": "context"},
    {"path": "team_id", "fmsave_class": "Player", "fmsave_field": "team_id", "kind": "context"},
    {"path": "club_join_date", "fmsave_class": "Player", "fmsave_field": "club_join_date", "kind": "context"},
    {"path": "ability.current", "fmsave_class": "Ability", "fmsave_field": "current", "kind": "ability"},
    {"path": "ability.potential", "fmsave_class": "Ability", "fmsave_field": "potential", "kind": "ability"},
    {"path": "ability.potential_range_code", "fmsave_class": "Ability", "fmsave_field": "potential_range_code", "kind": "ability"},
    {"path": "reputation.current", "fmsave_class": "Reputation", "fmsave_field": "current", "kind": "context"},
    {"path": "reputation.world", "fmsave_class": "Reputation", "fmsave_field": "world", "kind": "context"},
    {"path": "positions.natural", "fmsave_class": "Player", "fmsave_field": "natural_positions", "kind": "position"},
    {"path": "positions.accomplished", "fmsave_class": "Player", "fmsave_field": "accomplished_positions", "kind": "position"},
    {"path": "positions.group", "fmsave_class": "Player", "fmsave_field": "natural_positions", "kind": "position"},
    {"path": "left_foot", "fmsave_class": "Player", "fmsave_field": "left_foot", "kind": "attribute"},
    {"path": "right_foot", "fmsave_class": "Player", "fmsave_field": "right_foot", "kind": "attribute"},
    {"path": "morale", "fmsave_class": "Player", "fmsave_field": "morale", "kind": "context"},
    {"path": "raw_condition", "fmsave_class": "Player", "fmsave_field": "raw_condition", "kind": "context"},
    {"path": "raw_match_sharpness", "fmsave_class": "Player", "fmsave_field": "raw_match_sharpness", "kind": "context"},
    {"path": "transfer_value", "fmsave_class": "Player", "fmsave_field": "transfer_value", "kind": "context"},
    {"path": "transfer_value_state", "fmsave_class": "Player", "fmsave_field": "transfer_value_state", "kind": "context"},
    {"path": "traits", "fmsave_class": "Player", "fmsave_field": "traits", "kind": "context"},
    {"path": "on_loan", "fmsave_class": "Player", "fmsave_field": "on_loan", "kind": "context"},
    {"path": "loan_parent_club_name", "fmsave_class": "Player", "fmsave_field": "loan_parent_club_name", "kind": "context"},
    {"path": "loan_start", "fmsave_class": "Player", "fmsave_field": "loan_start", "kind": "context"},
    {"path": "loan_end", "fmsave_class": "Player", "fmsave_field": "loan_end", "kind": "context"},
    {"path": "suspensions_count", "fmsave_class": "Player", "fmsave_field": "suspensions", "kind": "context"},
    {"path": "contract.club_name", "fmsave_class": "Contract", "fmsave_field": "club_name", "kind": "contract"},
    {"path": "contract.wage", "fmsave_class": "Contract", "fmsave_field": "wage", "kind": "contract"},
    {"path": "contract.start", "fmsave_class": "Contract", "fmsave_field": "start", "kind": "contract"},
    {"path": "contract.end", "fmsave_class": "Contract", "fmsave_field": "end", "kind": "contract"},
    {"path": "contract.squad_status", "fmsave_class": "Contract", "fmsave_field": "squad_status", "kind": "contract"},
    {"path": "contract.kind", "fmsave_class": "Contract", "fmsave_field": "kind", "kind": "contract"},
    {"path": "contract.clauses_count", "fmsave_class": "Contract", "fmsave_field": "clauses", "kind": "contract"},
    {"path": "personality.adaptability", "fmsave_class": "Personality", "fmsave_field": "adaptability", "kind": "personality"},
    {"path": "personality.ambition", "fmsave_class": "Personality", "fmsave_field": "ambition", "kind": "personality"},
    {"path": "personality.loyalty", "fmsave_class": "Personality", "fmsave_field": "loyalty", "kind": "personality"},
    {"path": "personality.professionalism", "fmsave_class": "Personality", "fmsave_field": "professionalism", "kind": "personality"},
    {"path": "personality.temperament", "fmsave_class": "Personality", "fmsave_field": "temperament", "kind": "personality"},
]

ATTRIBUTE_GROUPS: dict[str, list[str]] = {
    "technical": [
        "crossing", "dribbling", "finishing", "heading", "long_shots", "marking",
        "off_the_ball", "passing", "penalty_taking", "tackling", "first_touch",
        "technique", "corners", "free_kick_taking", "long_throws",
    ],
    "goalkeeping": [
        "handling", "aerial_reach", "command_of_area", "communication", "kicking",
        "throwing", "one_on_ones", "reflexes", "eccentricity", "rushing_out", "punching",
    ],
    "mental": [
        "vision", "anticipation", "decisions", "positioning", "flair", "teamwork",
        "work_rate", "leadership", "bravery", "aggression", "determination",
        "composure", "concentration",
    ],
    "physical": [
        "acceleration", "strength", "stamina", "pace", "jumping_reach", "balance",
        "agility", "natural_fitness",
    ],
    "hidden": ["dirtiness", "consistency", "important_matches", "injury_proneness", "versatility"],
}
ATTRIBUTE_NAMES: list[str] = [name for names in ATTRIBUTE_GROUPS.values() for name in names]
ATTRIBUTE_GROUP_OF: dict[str, str] = {
    name: group for group, names in ATTRIBUTE_GROUPS.items() for name in names
}

POSITION_CODES = ["GK", "SW", "DL", "DC", "DR", "DM", "ML", "MC", "MR", "AML", "AMC", "AMR", "STC", "WBL", "WBR"]
POSITION_GROUP_OF = {
    "GK": "goalkeeper",
    "SW": "defender", "DL": "defender", "DC": "defender", "DR": "defender", "WBL": "defender", "WBR": "defender",
    "DM": "midfielder", "ML": "midfielder", "MC": "midfielder", "MR": "midfielder",
    "AML": "attacker", "AMC": "attacker", "AMR": "attacker", "STC": "attacker",
}

_CLUB_FIELDS = [
    "uid", "unique_id", "name", "short_name", "nation_id", "fa_nation_id", "city_id",
    "reputation", "last_league_position", "teams_count", "parent_club_uid", "parent_club_name",
    "gender",
]
_CONTRACT_FIELDS = [
    "player_uid", "player_name", "club_uid", "club_name", "team_id", "wage", "start", "end",
    "end_source", "squad_status", "kind", "clauses_count", "on_loan", "loan_start", "loan_end",
    "chain_length",
]


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------
def _is_missing(value: Any) -> bool:
    """True when a value carries no information (None, empty string/sequence/mapping)."""
    if value is None:
        return True
    if isinstance(value, str):
        return value.strip() == ""
    if isinstance(value, (list, tuple, dict, set)):
        return len(value) == 0
    return False


def _json_default(value: Any) -> Any:
    if isinstance(value, Enum):
        return value.value if hasattr(value, "value") else str(value)
    if isinstance(value, (datetime, date, time_of_day)):
        return value.isoformat()
    if isinstance(value, bytes):
        return value.hex()
    if is_dataclass(value) and not isinstance(value, type):
        return asdict(value)
    if isinstance(value, Path):
        return str(value)
    if isinstance(value, set):
        return sorted(value)
    if hasattr(value, "label") and hasattr(value, "raw"):
        label = getattr(value, "label", None)
        return {
            "label": getattr(label, "name", str(label)).lower() if label is not None else None,
            "raw": getattr(value, "raw", None),
        }
    return str(value)


def _coded(value: Any) -> dict[str, Any] | None:
    """Turn an fmsave CodedValue into {label, raw}; pass None through."""
    if value is None:
        return None
    label = getattr(value, "label", None)
    raw = getattr(value, "raw", value)
    return {
        "label": getattr(label, "name", str(label)).lower() if label is not None else None,
        "raw": raw,
    }


def sha256_file(path: Path, chunk_size: int = 1 << 20) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(chunk_size), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _rss_mb() -> float | None:
    if psutil is None:
        return None
    try:
        return round(psutil.Process(os.getpid()).memory_info().rss / (1024 * 1024), 2)
    except Exception:  # pragma: no cover - psutil is best effort
        return None


class MemoryProbe:
    """Peak Python allocation (tracemalloc) plus sampled RSS."""

    def __init__(self) -> None:
        self.rss_start = _rss_mb()
        self.rss_peak = self.rss_start
        self._tracemalloc_was_on = tracemalloc.is_tracing()
        if not self._tracemalloc_was_on:
            tracemalloc.start()

    def sample(self) -> None:
        rss = _rss_mb()
        if rss is not None:
            self.rss_peak = rss if self.rss_peak is None else max(self.rss_peak, rss)

    def finish(self) -> dict[str, Any]:
        current, peak = tracemalloc.get_traced_memory()
        if not self._tracemalloc_was_on:
            tracemalloc.stop()
        self.sample()
        return {
            "tracemalloc_peak_mb": round(peak / (1024 * 1024), 3),
            "tracemalloc_current_mb": round(current / (1024 * 1024), 3),
            "rss_start_mb": self.rss_start,
            "rss_peak_sampled_mb": self.rss_peak,
            "psutil_available": psutil is not None,
        }


def _get_path(row: dict[str, Any], path: str) -> Any:
    node: Any = row
    for part in path.split("."):
        if isinstance(node, dict):
            node = node.get(part)
        else:
            return None
        if node is None:
            return None
    return node


# ---------------------------------------------------------------------------
# fmsave version / build detection
# ---------------------------------------------------------------------------
def _info_to_dict(info: Any) -> dict[str, Any]:
    data: dict[str, Any] = {
        "game": getattr(info, "game", None),
        "build": getattr(info, "build", None),
        "build_number": getattr(info, "build_number", None),
        "known_build": getattr(info, "known_build", None),
        "db_version": getattr(info, "db_version", None),
        "game_date": None,
        "time_slot": getattr(info, "time_slot", None),
        "save_name": getattr(info, "save_name", None),
        "section_count": len(getattr(info, "sections", ()) or ()),
        "section_schemas": dict(getattr(info, "section_schemas", {}) or {}),
        "summary_strings": list(getattr(info, "summary_strings", ()) or ()),
        "file_name": getattr(info, "file_name", None),
    }
    game_date = getattr(info, "game_date", None)
    if isinstance(game_date, (date, datetime)):
        data["game_date"] = game_date.isoformat()
    return data


def detect_version(save_path: Path) -> dict[str, Any]:
    """Detect version/build without decoding any table (metadata only)."""
    started = time.perf_counter()
    captured: list[dict[str, str]] = []
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        save = fmsave.open(save_path)
        try:
            info = _info_to_dict(save.info)
        finally:
            save.close()
    for entry in caught:
        captured.append({"category": entry.category.__name__, "message": str(entry.message)})
    return {
        "info": info,
        "warnings": captured,
        "elapsed_ms": round((time.perf_counter() - started) * 1000, 2),
    }


# ---------------------------------------------------------------------------
# record flattening
# ---------------------------------------------------------------------------
def _extract_player(player: Any, nation_by_id: dict[int, Any]) -> dict[str, Any]:
    ability = player.ability
    reputation = player.reputation
    positions = player.positions
    personality = player.personality
    contract = player.contract

    position_ratings = {code.lower(): getattr(positions, code.lower()) for code in POSITION_CODES}
    natural = list(player.natural_positions)
    primary_group = "unknown"
    if natural:
        primary_group = POSITION_GROUP_OF.get(natural[0].upper(), "unknown")
    elif isinstance(player.attributes, object):
        best_code = max(position_ratings, key=lambda key: position_ratings[key], default=None)
        if best_code and position_ratings[best_code] >= 15:
            primary_group = POSITION_GROUP_OF.get(best_code.upper(), "unknown")

    nation = nation_by_id.get(player.nation_id) if player.nation_id is not None else None

    row: dict[str, Any] = {
        "uid": player.uid,
        "unique_id": player.unique_id,
        "name": player.name,
        "first_name": player.first_name,
        "last_name": player.last_name,
        "common_name": player.common_name,
        "full_name": player.full_name,
        "legal_name": player.legal_name,
        "birth_date": player.birth_date,
        "age": player.age,
        "nation_id": player.nation_id,
        "nation_database_id": getattr(nation, "database_id", None),
        "second_nation_ids": list(player.second_nation_ids),
        "height_cm": player.height_cm,
        "club_uid": player.club_uid,
        "club_name": player.club_name,
        "club_short_name": player.club_short_name,
        "team_id": player.team_id,
        "club_join_date": player.club_join_date,
        "ability": {
            "current": ability.current,
            "potential": ability.potential,
            "potential_range_code": ability.potential_range_code,
        },
        "reputation": {
            "bucket": reputation.bucket,
            "home": reputation.home,
            "current": reputation.current,
            "world": reputation.world,
        },
        "positions": {
            "natural": natural,
            "accomplished": list(player.accomplished_positions),
            "group": primary_group,
            "ratings": position_ratings,
        },
        "attributes": {name: getattr(player.attributes, name) for name in ATTRIBUTE_NAMES},
        "raw_attributes": {name: getattr(player.raw_attributes, name) for name in ATTRIBUTE_NAMES},
        "left_foot": player.left_foot,
        "right_foot": player.right_foot,
        "personality": None if personality is None else {
            "adaptability": personality.adaptability,
            "ambition": personality.ambition,
            "loyalty": personality.loyalty,
            "pressure": personality.pressure,
            "professionalism": personality.professionalism,
            "sportsmanship": personality.sportsmanship,
            "temperament": personality.temperament,
            "controversy": personality.controversy,
        },
        "morale": player.morale,
        "raw_morale": player.raw_morale,
        "raw_condition": player.raw_condition,
        "raw_match_sharpness": player.raw_match_sharpness,
        "transfer_value": player.transfer_value,
        "transfer_value_state": str(player.transfer_value_state),
        "traits": [_coded(trait) for trait in player.traits],
        "trait_bits": player.trait_bits,
        "on_loan": player.on_loan,
        "loan_parent_club_name": player.loan_parent_club_name,
        "loan_start": player.loan_start,
        "loan_end": player.loan_end,
        "suspensions_count": None if player.suspensions is None else len(player.suspensions),
        "contract": None,
    }
    if contract is not None:
        row["contract"] = {
            "player_uid": contract.player_uid,
            "player_name": contract.player_name,
            "club_uid": contract.club_uid,
            "club_name": contract.club_name,
            "team_id": contract.team_id,
            "wage": contract.wage,
            "start": contract.start,
            "end": contract.end,
            "end_source": str(contract.end_source),
            "squad_status": _coded(contract.squad_status),
            "kind": _coded(contract.kind),
            "clauses_count": len(contract.clauses),
            "on_loan": contract.on_loan,
            "loan_start": contract.loan_start,
            "loan_end": contract.loan_end,
            "chain_length": len(contract.chain),
        }
    return row


def _extract_club(club: Any) -> dict[str, Any]:
    return {
        "uid": club.uid,
        "unique_id": club.unique_id,
        "name": club.name,
        "short_name": club.short_name,
        "nation_id": club.nation_id,
        "fa_nation_id": club.fa_nation_id,
        "city_id": club.city_id,
        "reputation": club.reputation,
        "last_league_position": club.last_league_position,
        "teams_count": len(club.teams),
        "parent_club_uid": club.parent_club_uid,
        "parent_club_name": club.parent_club_name,
        "gender": _coded(club.gender),
    }


def _extract_contract(contract: Any) -> dict[str, Any]:
    return {
        "player_uid": contract.player_uid,
        "player_name": contract.player_name,
        "club_uid": contract.club_uid,
        "club_name": contract.club_name,
        "team_id": contract.team_id,
        "wage": contract.wage,
        "start": contract.start,
        "end": contract.end,
        "end_source": str(contract.end_source),
        "squad_status": _coded(contract.squad_status),
        "kind": _coded(contract.kind),
        "clauses_count": len(contract.clauses),
        "on_loan": contract.on_loan,
        "loan_start": contract.loan_start,
        "loan_end": contract.loan_end,
        "chain_length": len(contract.chain),
    }


# ---------------------------------------------------------------------------
# analysis
# ---------------------------------------------------------------------------
_STATUS_CACHE: dict[tuple[str, str], str] = {}


def fmsave_field_status(class_name: str, field_name: str) -> str:
    """fmsave's own verified/unconfirmed status for a field, or "unregistered"."""
    key = (class_name, field_name)
    if key in _STATUS_CACHE:
        return _STATUS_CACHE[key]
    try:
        record_class = getattr(fmsave, class_name)
        status = fmsave.field_status(record_class, field_name)
    except (AttributeError, KeyError, TypeError):
        status = "unregistered"
    _STATUS_CACHE[key] = status
    return status


def _analyse_players(players: list[dict[str, Any]]) -> dict[str, Any]:
    total = len(players)
    fields: dict[str, Any] = {}
    missing: list[dict[str, Any]] = []
    unconfirmed: list[dict[str, Any]] = []

    for spec in PLAYER_FIELD_SPEC:
        path = spec["path"]
        present = sum(1 for row in players if not _is_missing(_get_path(row, path)))
        status = fmsave_field_status(spec["fmsave_class"], spec["fmsave_field"])
        fields[path] = {
            "present": present,
            "missing": total - present,
            "rate": round(present / total, 4) if total else None,
            "fmsave_status": status,
            "kind": spec["kind"],
        }
        if total and present < total:
            missing.append({"field": path, "missing": total - present, "rate": round(present / total, 4)})
        if status == "unconfirmed":
            unconfirmed.append({"field": path, "present": present, "total": total})

    attributes: dict[str, Any] = {}
    for name in ATTRIBUTE_NAMES:
        present = out_of_range = 0
        for row in players:
            value = _get_path(row, f"attributes.{name}")
            if isinstance(value, int):
                present += 1
                if not 1 <= value <= 20:
                    out_of_range += 1
        attributes[name] = {
            "group": ATTRIBUTE_GROUP_OF[name],
            "present": present,
            "total": total,
            "rate": round(present / total, 4) if total else None,
            "out_of_range": out_of_range,
            "fmsave_status": fmsave_field_status("Attributes", name),
        }

    position_counts = {code: 0 for code in POSITION_CODES}
    position_ratings_over_15 = {code: 0 for code in POSITION_CODES}
    groups = {"goalkeeper": 0, "defender": 0, "midfielder": 0, "attacker": 0, "unknown": 0}
    for row in players:
        for code in row["positions"]["natural"]:
            if code.upper() in position_counts:
                position_counts[code.upper()] += 1
        for code, rating in row["positions"]["ratings"].items():
            if isinstance(rating, int) and rating >= 15:
                position_ratings_over_15[code.upper()] += 1
        group = row["positions"]["group"]
        groups[group if group in groups else "unknown"] += 1

    return {
        "fields": fields,
        "missing_fields": sorted(missing, key=lambda item: item["missing"], reverse=True),
        "unconfirmed_fields": unconfirmed,
        "attributes": attributes,
        "positions": {
            "natural_counts": position_counts,
            "rating_ge_15_counts": position_ratings_over_15,
            "primary_group_counts": groups,
        },
    }


def _write_csv(rows: list[dict[str, Any]], path: Path, columns: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        for row in rows:
            flat: dict[str, Any] = {}
            for column in columns:
                value = _get_path(row, column)
                if isinstance(value, (list, dict)):
                    flat[column] = json.dumps(value, ensure_ascii=False, default=_json_default)
                elif isinstance(value, (date, datetime)):
                    flat[column] = value.isoformat()
                elif isinstance(value, Enum):
                    flat[column] = value.value
                elif value is None:
                    flat[column] = ""
                else:
                    flat[column] = value
            writer.writerow(flat)


PLAYER_CSV_COLUMNS = [
    "uid", "unique_id", "name", "first_name", "last_name", "common_name", "birth_date", "age",
    "nation_id", "nation_database_id", "club_uid", "club_name", "team_id", "height_cm",
    "ability.current", "ability.potential", "positions.natural", "positions.group",
    "left_foot", "right_foot", "morale", "raw_condition", "transfer_value",
    "contract.club_name", "contract.wage", "contract.start", "contract.end",
    "contract.squad_status", "contract.kind", "personality.professionalism", "personality.ambition",
    *[f"attributes.{name}" for name in ATTRIBUTE_NAMES],
]

CLUB_CSV_COLUMNS = _CLUB_FIELDS
CONTRACT_CSV_COLUMNS = _CONTRACT_FIELDS


# ---------------------------------------------------------------------------
# main pipeline
# ---------------------------------------------------------------------------
def run(
    save_path: Path,
    *,
    test_class: str,
    out_dir: Path,
    strict: bool = False,
    limit_players: int | None = None,
    sample_size: int = 5,
    keep_copy: bool = False,
) -> dict[str, Any]:
    started = time.perf_counter()
    report: dict[str, Any] = {
        "schema": SCHEMA_ID,
        "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "test_class": test_class,
        "test_class_note": (
            "真实 FM27 存档测试"
            if test_class == "real"
            else "模拟数据测试：合成 fixture，不是真实 FM27 存档，不能证明真实存档兼容性"
        ),
        "strict": strict,
        "environment": {
            "fmsave_version": fmsave.__version__,
            "python_version": platform.python_version(),
            "platform": platform.platform(),
            "machine": platform.machine(),
            "executable": sys.executable,
        },
        "source": {},
        "version_detection": None,
        "timings_ms": {},
        "memory": {},
        "counts": {},
        "positions": {},
        "attributes": {},
        "fields": {},
        "missing_fields": [],
        "unconfirmed_fields": [],
        "coverage_from_fmsave": {},
        "warnings": [],
        "errors": [],
        "optional_errors": [],
        "exports": {},
    }

    save_path = save_path.expanduser().resolve()
    if not save_path.is_file():
        report["errors"].append({"phase": "validate", "error_type": "FileNotFoundError", "message": str(save_path)})
        return report

    source_sha_before = sha256_file(save_path)
    stat = save_path.stat()
    report["source"] = {
        "path": str(save_path),
        "file_name": save_path.name,
        "size_bytes": stat.st_size,
        "mtime": datetime.fromtimestamp(stat.st_mtime).astimezone().isoformat(timespec="seconds"),
        "sha256": source_sha_before,
        "read_only_mode": "original opened read-only for hashing, never written",
    }

    work_dir = Path(tempfile.mkdtemp(prefix="pitchlens_poc_"))
    copy_path = work_dir / ("copy" + save_path.suffix.lower())
    memory = MemoryProbe()
    try:
        copy_started = time.perf_counter()
        shutil.copy2(save_path, copy_path)
        copy_elapsed = round((time.perf_counter() - copy_started) * 1000, 2)
        copy_sha = sha256_file(copy_path)
        report["source"]["copy_path"] = str(copy_path)
        report["source"]["copy_sha256"] = copy_sha
        report["source"]["copy_matches_source"] = copy_sha == source_sha_before
        report["timings_ms"]["copy"] = copy_elapsed
        memory.sample()

        # 1. version / build detection (metadata only)
        detection = detect_version(copy_path)
        report["version_detection"] = detection["info"]
        report["warnings"].extend(detection["warnings"])
        report["timings_ms"]["open_and_detect"] = detection["elapsed_ms"]

        # 2. table reads, each timed and error-isolated
        players_table = clubs_table = contracts_table = nations_table = None
        suspensions_table = None
        save = None
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            open_started = time.perf_counter()
            save = fmsave.open(copy_path, strict=strict)
            report["timings_ms"]["open"] = round((time.perf_counter() - open_started) * 1000, 2)
            memory.sample()

            def _read(name: str, function: Any, *, optional: bool = False) -> Any:
                phase_started = time.perf_counter()
                try:
                    result = function()
                    report["timings_ms"][name] = round((time.perf_counter() - phase_started) * 1000, 2)
                    report["counts"][name] = len(result)
                    memory.sample()
                    return result
                except Exception as exc:  # noqa: BLE001 - the POC must classify every failure
                    report["timings_ms"][name] = round((time.perf_counter() - phase_started) * 1000, 2)
                    target = "optional_errors" if optional else "errors"
                    report[target].append({
                        "phase": name,
                        "error_type": type(exc).__name__,
                        "message": str(exc),
                    })
                    return None

            clubs_table = _read("clubs", save.clubs)
            nations_table = _read("nations", save.nations, optional=True)
            players_table = _read("players", save.players)
            contracts_table = _read("contracts", save.contracts)
            suspensions_table = _read("suspensions", save.suspensions)
            memory.sample()

            if save is not None:
                save.close()

        for entry in caught:
            report["warnings"].append({"category": entry.category.__name__, "message": str(entry.message)})

        nation_by_id = {nation.nation_id: nation for nation in (nations_table or [])}
        flatten_started = time.perf_counter()
        club_rows = [_extract_club(club) for club in (clubs_table or [])]
        player_rows = [_extract_player(player, nation_by_id) for player in (players_table or [])]
        contract_rows = [_extract_contract(contract) for contract in (contracts_table or [])]
        report["timings_ms"]["flatten"] = round((time.perf_counter() - flatten_started) * 1000, 2)
        if limit_players is not None:
            player_rows = player_rows[:limit_players]

        report["counts"].update({
            "players": len(player_rows),
            "clubs": len(club_rows),
            "contracts": len(contract_rows),
            "suspensions": 0 if suspensions_table is None else len(suspensions_table),
            "nations": 0 if nations_table is None else len(nations_table),
        })
        report["coverage_from_fmsave"] = {
            "players": dict(players_table.coverage) if players_table is not None else {},
            "clubs": dict(clubs_table.coverage) if clubs_table is not None else {},
            "contracts": dict(contracts_table.coverage) if contracts_table is not None else {},
        }

        analysis_started = time.perf_counter()
        analysis = _analyse_players(player_rows)
        report["timings_ms"]["analyse"] = round((time.perf_counter() - analysis_started) * 1000, 2)
        report["fields"] = analysis["fields"]
        report["missing_fields"] = analysis["missing_fields"]
        report["unconfirmed_fields"] = analysis["unconfirmed_fields"]
        report["attributes"] = analysis["attributes"]
        report["positions"] = analysis["positions"]

        # 3. exports
        export_started = time.perf_counter()
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "players.json").write_text(
            json.dumps(player_rows, ensure_ascii=False, indent=2, default=_json_default), encoding="utf-8"
        )
        (out_dir / "clubs.json").write_text(
            json.dumps(club_rows, ensure_ascii=False, indent=2, default=_json_default), encoding="utf-8"
        )
        (out_dir / "contracts.json").write_text(
            json.dumps(contract_rows, ensure_ascii=False, indent=2, default=_json_default), encoding="utf-8"
        )
        _write_csv(player_rows, out_dir / "players.csv", PLAYER_CSV_COLUMNS)
        _write_csv(club_rows, out_dir / "clubs.csv", CLUB_CSV_COLUMNS)
        _write_csv(contract_rows, out_dir / "contracts.csv", CONTRACT_CSV_COLUMNS)
        report["timings_ms"]["export_bulk"] = round((time.perf_counter() - export_started) * 1000, 2)

        sample_started = time.perf_counter()
        sample = player_rows[:sample_size]
        (out_dir / "sample_output.json").write_text(
            json.dumps(
                {
                    "schema": SCHEMA_ID,
                    "test_class": test_class,
                    "test_class_note": report["test_class_note"],
                    "source": report["source"],
                    "version_detection": report["version_detection"],
                    "player_count": len(player_rows),
                    "sample_players": sample,
                },
                ensure_ascii=False,
                indent=2,
                default=_json_default,
            ),
            encoding="utf-8",
        )
        _write_csv(sample, out_dir / "sample_output.csv", PLAYER_CSV_COLUMNS)
        report["timings_ms"]["export_sample"] = round((time.perf_counter() - sample_started) * 1000, 2)

        report["exports"] = {
            "dir": str(out_dir),
            "players_json": str(out_dir / "players.json"),
            "players_csv": str(out_dir / "players.csv"),
            "clubs_json": str(out_dir / "clubs.json"),
            "contracts_json": str(out_dir / "contracts.json"),
        }
    except Exception as exc:  # noqa: BLE001 - top-level guard so a report is always written
        report["errors"].append({"phase": "pipeline", "error_type": type(exc).__name__, "message": str(exc)})
    finally:
        report["memory"] = memory.finish()
        report["timings_ms"]["total"] = round((time.perf_counter() - started) * 1000, 2)
        source_sha_after = sha256_file(save_path)
        report["source"]["sha256_after"] = source_sha_after
        report["source"]["unchanged"] = source_sha_after == source_sha_before
        if keep_copy:
            report["source"]["kept_copy_path"] = str(copy_path)
        else:
            shutil.rmtree(work_dir, ignore_errors=True)

    report["result"] = (
        "ok" if not report["errors"] and report["counts"].get("players", 0) > 0 else "failed_or_empty"
    )
    return report


def _print_summary(report: dict[str, Any]) -> None:
    version = report.get("version_detection") or {}
    print("=" * 72)
    print(f"PitchLens FM27 Parser POC — {report['test_class_note']}")
    print("=" * 72)
    print(f"存档: {report['source'].get('path')}")
    print(f"SHA-256: {report['source'].get('sha256')}  原档未修改: {report['source'].get('unchanged')}")
    print(f"游戏: {version.get('game')}  build: {version.get('build')}  known_build: {version.get('known_build')}")
    print(f"数据库版本: {version.get('db_version')}  游戏内日期: {version.get('game_date')}")
    counts = report.get("counts", {})
    print(f"球员: {counts.get('players')}  俱乐部: {counts.get('clubs')}  合同: {counts.get('contracts')}")
    timings = report.get("timings_ms", {})
    peak = report.get("memory", {}).get("tracemalloc_peak_mb")
    print(f"耗时: open={timings.get('open')}ms  players={timings.get('players')}ms  total={timings.get('total')}ms")
    print(f"内存: tracemalloc peak={peak}MB  RSS peak≈{report.get('memory', {}).get('rss_peak_sampled_mb')}MB")
    if report.get("missing_fields"):
        print(f"缺失字段: {len(report['missing_fields'])} 项，前 5: "
              + ", ".join(f"{item['field']}({item['missing']})" for item in report["missing_fields"][:5]))
    print(f"Warnings: {len(report.get('warnings', []))}  Errors: {len(report.get('errors', []))}")
    for error in report.get("errors", []):
        print(f"  [ERROR] {error['phase']}: {error['error_type']}: {error['message']}")
    print("=" * 72)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="PitchLens FM27 parser proof of concept")
    parser.add_argument("save", type=Path, help="path to a Football Manager 27 save file")
    parser.add_argument(
        "--test-class", required=True, choices=("real", "simulated"),
        help="real = real FM27 save; simulated = synthetic fixture. Required so reports cannot lie.",
    )
    parser.add_argument("--out", type=Path, default=None, help="output directory (default: results/run-<timestamp>)")
    parser.add_argument("--strict", action="store_true", help="fmsave strict mode: blocking reader checks raise")
    parser.add_argument("--limit-players", type=int, default=None, help="truncate exported players (debugging only)")
    parser.add_argument("--sample-size", type=int, default=5)
    parser.add_argument("--keep-copy", action="store_true", help="keep the temp copy (debugging only)")
    args = parser.parse_args(argv)

    out_dir = args.out or (Path(__file__).resolve().parent / "results" / time.strftime("run-%Y%m%d-%H%M%S"))
    report = run(
        args.save,
        test_class=args.test_class,
        out_dir=out_dir,
        strict=args.strict,
        limit_players=args.limit_players,
        sample_size=args.sample_size,
        keep_copy=args.keep_copy,
    )
    out_dir.mkdir(parents=True, exist_ok=True)
    report_path = out_dir / "run_report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2, default=_json_default), encoding="utf-8")
    _print_summary(report)
    print(f"报告: {report_path}")

    if report["errors"] and not report["counts"].get("players"):
        return 3
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
