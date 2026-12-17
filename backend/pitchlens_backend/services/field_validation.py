"""Fields verified by human in-game comparison rather than by fmsave's registry.

fmsave's own field-status registry marks CA/PA as ``unconfirmed`` because it
cannot prove their semantics.  On 2026-12-05 a 20-player manual sample was
compared against the same save inside the game: 17 players could be located and
**all 17 matched exactly** (see ``docs/ca_pa_validation.md``).  The user accepted
17/20 (below the original 20-player gate) and asked for CA/PA to be promoted to
``verified``.

For v1.2.0 the user supplied in-game values for a second 17-player sample
(2026-12-17).  Save values were read from the imported snapshot and compared;
``contract.wage``, ``contract.start``, ``club_name`` and ``unique_id`` matched
17/17, so they are promoted for the same exact FM27 build.  ``age`` matched
15/17 exactly; for S01 and S09 the game value was one year higher.  The user
confirmed that the difference comes from the time gap between the test save
and the save used for the in-game check and accepted it, so ``age`` is promoted
for the same exact build as well.  The original fmsave status and the two
non-identical sample values are kept in the notes/evidence; see
``docs/v1.2.0_manual_validation.md``.

The promotion is scoped to the exact game/build that was validated: the sample
proves how *fmsave decodes that build*, not that every future build is decoded
identically.  A new build therefore falls back to ``unconfirmed`` until it is
validated in turn.
"""

from __future__ import annotations

from dataclasses import dataclass, replace

from ..parser.fmsave_adapter import FieldEvidence
from ..schemas.enums import EntityType, FieldStatus

REFERENCE = "docs/ca_pa_validation.md"
V120_REFERENCE = "docs/v1.2.0_manual_validation.md"

#: Transfer value is a different fmsave field from the legacy
#: ``contract.value`` path.  Its registry entry is verified, but we promote the
#: adapter's evidence only for the exact game/build probed.  Other builds keep
#: their original unconfirmed status.  Wage and contract start are promoted only
#: by their own manual sample in ``MANUAL_VERIFICATIONS`` below.
SOURCE_VERIFICATIONS: tuple[tuple[str, str, str, str], ...] = (
    (
        "contract.value",
        "FM27",
        "27.1.1+2511875",
        "fmsave field_status(Player.transfer_value)=verified; "
        "PitchLens source-verified for FM27 27.1.1+2511875; stored unit unchanged",
    ),
)


@dataclass(frozen=True)
class ManualVerification:
    """One field whose semantics were checked by hand for one game/build."""

    field_name: str
    game: str
    build: str
    note: str


#: Add one entry per validated field/build, with the evidence reference.
MANUAL_VERIFICATIONS: tuple[ManualVerification, ...] = (
    ManualVerification(
        "ability.current",
        "FM27",
        "27.1.1+2511875",
        "manual validation 17/17 exact against in-game CA (2026-12-05); "
        f"see {REFERENCE}",
    ),
    ManualVerification(
        "ability.potential",
        "FM27",
        "27.1.1+2511875",
        "manual validation 17/17 exact against in-game PA (2026-12-05); "
        f"see {REFERENCE}",
    ),
    ManualVerification(
        "contract.wage",
        "FM27",
        "27.1.1+2511875",
        "PitchLens 人工对拍验证，fmsave 原始状态 unconfirmed；"
        "17/17 与游戏内周薪一致，原始存储单位未转换（2026-12-17）；"
        f"see {V120_REFERENCE}",
    ),
    ManualVerification(
        "contract.start",
        "FM27",
        "27.1.1+2511875",
        "PitchLens 人工对拍验证，fmsave 原始状态 unconfirmed；"
        "17/17 与游戏内合同开始日期为同一日历日，游戏日期格式归一为 ISO"
        "（2026-12-17）；"
        f"see {V120_REFERENCE}",
    ),
    ManualVerification(
        "club_name",
        "FM27",
        "27.1.1+2511875",
        "PitchLens 人工对拍验证，fmsave 原始状态 unconfirmed；"
        "17/17 与游戏内俱乐部名称一致（2026-12-17）；"
        f"see {V120_REFERENCE}",
    ),
    ManualVerification(
        "unique_id",
        "FM27",
        "27.1.1+2511875",
        "PitchLens 人工对拍验证，fmsave 原始状态 unconfirmed；"
        "17/17 与游戏内 Unique ID 一致；不替代内部 player_uid（2026-12-17）；"
        f"see {V120_REFERENCE}",
    ),
    ManualVerification(
        "age",
        "FM27",
        "27.1.1+2511875",
        "PitchLens 人工对拍验证，fmsave 原始状态 unconfirmed；"
        "17 人样本中 15/17 与存档值一致，2 例差 1 经用户确认为测试存档与"
        "游戏存档的时间差并接受（2026-12-17）；"
        f"see {V120_REFERENCE}",
    ),
)


def manual_note(field_name: str, *, game: str, build: str) -> str | None:
    """Return the promoted note for ``field_name``, or ``None`` if not validated."""
    for item in MANUAL_VERIFICATIONS:
        if item.field_name == field_name and item.game == game and item.build == build:
            return item.note
    return None


def apply_manual_verifications(
    evidence: list[FieldEvidence],
    *,
    game: str,
    build: str,
) -> list[FieldEvidence]:
    """Upgrade matching ``unconfirmed`` aggregate rows to ``verified``.

    Only player fields that the registry marked ``unconfirmed`` are touched:
    a ``missing`` row keeps its status (a field with no values cannot be
    promoted), and already-verified rows are left alone.
    """
    promoted: dict[str, str] = {
        item.field_name: item.note
        for item in MANUAL_VERIFICATIONS
        if item.game == game and item.build == build
    }
    if not promoted:
        return evidence

    resolved: list[FieldEvidence] = []
    for item in evidence:
        note = promoted.get(item.field_name) if item.entity is EntityType.PLAYER else None
        if note is not None and item.status is FieldStatus.UNCONFIRMED:
            resolved.append(
                replace(
                    item,
                    status=FieldStatus.VERIFIED,
                    note=f"{item.note}; {note}" if item.note else note,
                )
            )
        else:
            resolved.append(item)
    return resolved


def apply_source_verifications(
    evidence: list[FieldEvidence],
    *,
    game: str,
    build: str,
) -> list[FieldEvidence]:
    """Promote a source-registry field only for the exact probed build.

    Missing rows and already-verified rows are left as-is.  Unconfirmed
    financial fields (wage, start) are not promoted by this function; they are
    promoted only by their own manual evidence in ``MANUAL_VERIFICATIONS``.
    """
    promoted = {
        field: note
        for field, target_game, target_build, note in SOURCE_VERIFICATIONS
        if target_game == game and target_build == build
    }
    if not promoted:
        return evidence
    resolved: list[FieldEvidence] = []
    for item in evidence:
        note = promoted.get(item.field_name) if item.entity is EntityType.PLAYER else None
        if note is not None and item.status is FieldStatus.UNCONFIRMED:
            resolved.append(
                replace(
                    item,
                    status=FieldStatus.VERIFIED,
                    note=f"{item.note}; {note}" if item.note else note,
                )
            )
        else:
            resolved.append(item)
    return resolved


__all__ = [
    "MANUAL_VERIFICATIONS",
    "SOURCE_VERIFICATIONS",
    "ManualVerification",
    "REFERENCE",
    "V120_REFERENCE",
    "apply_manual_verifications",
    "apply_source_verifications",
    "manual_note",
]
