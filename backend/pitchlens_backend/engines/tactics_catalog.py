"""PitchLens FM26/27 tactics catalogue: positions, phase roles and formations.

The role model follows FM26/FM27's two-phase system: every player has an In
Possession (IP) role and an Out of Possession (OOP) role; there are no
Defend/Support/Attack duties.  Role names and slot eligibility were transcribed
from the public FM26/FM27 role guide (AssMan.AI, updated 2026-12-01); the
Chinese descriptions and attribute-fit weights are PitchLens's own editorial
summaries, not Sports Interactive data.

The 12 preset formations and their coordinates come from the FM26 formation
index.  Eighteen additional classic shapes are included so the tactics board is
not limited to the default picker.  ``SW`` (Sweeper) is kept in the position
reference for older player data, but FM26/FM27 formations do not field it.
"""

from __future__ import annotations

from dataclasses import dataclass
from types import MappingProxyType

PHASE_IP = "in_possession"
PHASE_OOP = "out_of_possession"

SLOT_GROUPS: tuple[tuple[str, str], ...] = (
    ("GK", "门将"),
    ("FB", "边后卫"),
    ("WB", "翼卫"),
    ("CB", "中后卫"),
    ("DM", "后腰"),
    ("CM", "中前卫"),
    ("WM", "边前卫"),
    ("WAM", "边锋"),
    ("AM", "前腰"),
    ("ST", "中锋"),
)
SLOT_GROUP_LABELS = dict(SLOT_GROUPS)


@dataclass(frozen=True)
class PositionDef:
    code: str
    name: str
    name_zh: str
    line: str
    group: str
    slot_group: str | None
    in_formation: bool
    description: str


@dataclass(frozen=True)
class RoleDef:
    key: str
    name: str
    name_zh: str
    short_zh: str
    phase: str
    group: str
    slots: tuple[str, ...]
    description: str
    tags: tuple[str, ...] = ()
    side: str = "any"
    requires: str | None = None
    descriptor: str | None = None
    alias: str | None = None
    # (kind, profile_code, factor) — kind is "pos" (position profile) or
    # "role" (generic role profile).  Factors are normalised before blending.
    fit_mix: tuple[tuple[str, str, float], ...] = ()


def _pos(
    code: str,
    name: str,
    name_zh: str,
    line: str,
    group: str,
    slot_group: str | None,
    in_formation: bool,
    description: str,
) -> PositionDef:
    return PositionDef(
        code=code,
        name=name,
        name_zh=name_zh,
        line=line,
        group=group,
        slot_group=slot_group,
        in_formation=in_formation,
        description=description,
    )


POSITIONS: tuple[PositionDef, ...] = (
    _pos("GK", "Goalkeeper", "门将", "goalkeeper", "goalkeeper", "GK", True,
         "镇守球门，负责扑救、出击与后场分配。"),
    _pos("DL", "Left Back", "左后卫", "defence", "defender", "FB", True,
         "左侧边路防守，兼顾套上助攻与传中。"),
    _pos("DC", "Centre Back", "中后卫", "defence", "defender", "CB", True,
         "中路防守核心，负责盯人、争顶与保护禁区。"),
    _pos("DR", "Right Back", "右后卫", "defence", "defender", "FB", True,
         "右侧边路防守，兼顾套上助攻与传中。"),
    _pos("WBL", "Wing-Back (Left)", "左翼卫", "defence", "defender", "WB", True,
         "三中卫或五后卫体系中的左侧翼卫，覆盖整条左路。"),
    _pos("WBR", "Wing-Back (Right)", "右翼卫", "defence", "defender", "WB", True,
         "三中卫或五后卫体系中的右侧翼卫，覆盖整条右路。"),
    _pos("DM", "Defensive Midfielder", "后腰", "midfield", "midfielder", "DM", True,
         "站在防线身前的屏障，负责拦截、保护与出球。"),
    _pos("ML", "Left Midfielder", "左中场", "midfield", "midfielder", "WM", True,
         "四中场体系中的左侧球员，负责边路推进与回防。"),
    _pos("MC", "Central Midfielder", "中前卫", "midfield", "midfielder", "CM", True,
         "中场中枢，连接后场与前场，兼顾攻守。"),
    _pos("MR", "Right Midfielder", "右中场", "midfield", "midfielder", "WM", True,
         "四中场体系中的右侧球员，负责边路推进与回防。"),
    _pos("AML", "Attacking Midfielder (Left)", "左边锋", "attack", "attacker", "WAM", True,
         "左侧高位攻击手，负责内切、突破与终结。"),
    _pos("AMC", "Attacking Midfielder (Centre)", "前腰", "attack", "attacker", "AM", True,
         "活动在对方中场与防线之间，负责创造与后插上。"),
    _pos("AMR", "Attacking Midfielder (Right)", "右边锋", "attack", "attacker", "WAM", True,
         "右侧高位攻击手，负责内切、突破与终结。"),
    _pos("STC", "Striker", "中锋", "attack", "attacker", "ST", True,
         "顶在进攻最前端，负责背身、跑位与进球。"),
    _pos("SW", "Sweeper", "清道夫", "defence", "defender", None, False,
         "旧版自由人位置，在防线身后清扫危险；FM26/27 阵型不再提供该位置，仅保留于历史球员数据。"),
)


def _ip(
    slug: str,
    name: str,
    name_zh: str,
    short_zh: str,
    group: str,
    slots: tuple[str, ...],
    description: str,
    *,
    tags: tuple[str, ...] = (),
    side: str = "any",
    requires: str | None = None,
    fit_mix: tuple[tuple[str, str, float], ...],
) -> RoleDef:
    return RoleDef(
        key=f"ip:{slug}",
        name=name,
        name_zh=name_zh,
        short_zh=short_zh,
        phase=PHASE_IP,
        group=group,
        slots=slots,
        description=description,
        tags=tags,
        side=side,
        requires=requires,
        fit_mix=fit_mix,
    )


def _oop(
    slug: str,
    name: str,
    name_zh: str,
    short_zh: str,
    group: str,
    slots: tuple[str, ...],
    description: str,
    *,
    tags: tuple[str, ...] = (),
    side: str = "any",
    requires: str | None = None,
    descriptor: str | None = None,
    alias: str | None = None,
    fit_mix: tuple[tuple[str, str, float], ...],
) -> RoleDef:
    return RoleDef(
        key=f"oop:{slug}",
        name=name,
        name_zh=name_zh,
        short_zh=short_zh,
        phase=PHASE_OOP,
        group=group,
        slots=slots,
        description=description,
        tags=tags,
        side=side,
        requires=requires,
        descriptor=descriptor,
        alias=alias,
        fit_mix=fit_mix,
    )


def _mix(*parts: tuple[str, str, float]) -> tuple[tuple[str, str, float], ...]:
    return parts


IN_POSSESSION_ROLES: tuple[RoleDef, ...] = (
    # -- Goalkeepers (3) ---------------------------------------------------
    _ip("goalkeeper", "Goalkeeper", "门将", "门将", "GK", ("GK",),
        "均衡的门将职责，按球队策略分配球权。",
        fit_mix=_mix(("pos", "GK", 1.0))),
    _ip("ball_playing_goalkeeper", "Ball-Playing Goalkeeper", "出球门将", "出球门将", "GK", ("GK",),
        "参与后场组织，承担更高传球风险。",
        tags=("表现型", "游走"),
        fit_mix=_mix(("pos", "GK", 1.0))),
    _ip("no_nonsense_goalkeeper", "No-Nonsense Goalkeeper", "稳健门将", "稳健门将", "GK", ("GK",),
        "以减少风险为先：减少盘带，传球更保守。",
        tags=("谨慎", "坚守位置"),
        fit_mix=_mix(("pos", "GK", 1.0))),
    # -- Full-backs and wing-backs (6) ------------------------------------
    _ip("full_back", "Full-Back", "边后卫", "边后卫", "FB", ("FB",),
        "留在边路、遵循战术位置的传统边后卫。",
        tags=("坚守位置", "保持宽度"),
        fit_mix=_mix(("pos", "DL", 1.0))),
    _ip("wing_back", "Wing-Back", "翼卫", "翼卫", "WB", ("FB", "WB"),
        "在边路大幅前插，兼顾防守与传中。",
        tags=("积极前插", "保持宽度"),
        fit_mix=_mix(("pos", "WBL", 1.0))),
    _ip("inside_wing_back", "Inside Wing-Back", "内收翼卫", "内收翼卫", "WB", ("FB", "WB"),
        "从边路防线出发，推进阶段内收至后腰位置。",
        tags=("坚守位置", "内收至后腰"),
        fit_mix=_mix(("pos", "WBL", 0.55), ("pos", "DM", 0.45))),
    _ip("inside_full_back", "Inside Full-Back", "内收边后卫", "内收边卫", "FB", ("FB",),
        "从边后卫位置出发，推进阶段内收为外侧中卫。",
        tags=("坚守位置", "内收至中卫"),
        fit_mix=_mix(("pos", "DL", 0.6), ("pos", "DC", 0.4))),
    _ip("playmaking_wing_back", "Playmaking Wing-Back", "组织型翼卫", "组织翼卫", "WB", ("FB", "WB"),
        "内收到中场腹地，从边路发起组织。",
        tags=("内收至后腰", "表现型"),
        fit_mix=_mix(("pos", "WBL", 0.5), ("pos", "DM", 0.25), ("role", "playmaker", 0.25))),
    _ip("advanced_wing_back", "Advanced Wing-Back", "进攻型翼卫", "进攻翼卫", "WB", ("WB",),
        "高位且贴边，像边前卫一样持续冲击防线。",
        tags=("积极前插", "保持宽度"),
        fit_mix=_mix(("pos", "WBL", 0.5), ("role", "winger", 0.5))),
    # -- Centre-backs (6) --------------------------------------------------
    _ip("centre_back", "Centre-Back", "中后卫", "中后卫", "CB", ("CB",),
        "稳守位置的基础中卫。",
        tags=("坚守位置",),
        fit_mix=_mix(("pos", "DC", 1.0))),
    _ip("advanced_centre_back", "Advanced Centre-Back", "前压中后卫", "前压中卫", "CB", ("CB",),
        "由中卫位置起步，推进阶段前压至后腰。",
        tags=("前压至后腰", "表现型"),
        fit_mix=_mix(("pos", "DC", 0.6), ("role", "central_midfielder", 0.4))),
    _ip("ball_playing_centre_back", "Ball-Playing Centre-Back", "出球中后卫", "出球中卫", "CB", ("CB",),
        "承担更高传球风险，从后场组织进攻。",
        tags=("表现型", "坚守位置"),
        fit_mix=_mix(("pos", "DC", 0.6), ("role", "playmaker", 0.4))),
    _ip("no_nonsense_centre_back", "No-Nonsense Centre-Back", "稳健中后卫", "稳健中卫", "CB", ("CB",),
        "减少风险，传球更直接，优先解围。",
        tags=("坚守位置", "谨慎"),
        fit_mix=_mix(("pos", "DC", 0.75), ("role", "centre_back", 0.25))),
    _ip("wide_centre_back", "Wide Centre-Back", "外侧中卫", "外侧中卫", "CB", ("CB",),
        "三中卫体系的外侧中卫，拉开宽度并稳固后场。",
        tags=("坚守位置", "保持宽度"), requires="wide_cb",
        fit_mix=_mix(("pos", "DC", 0.6), ("role", "full_back", 0.4))),
    _ip("overlapping_centre_back", "Overlapping Centre-Back", "套边中后卫", "套边中卫", "CB", ("CB",),
        "三中卫体系的外侧中卫，主动前插套边。",
        tags=("积极前插", "保持宽度"), requires="wide_cb",
        fit_mix=_mix(("pos", "DC", 0.5), ("role", "full_back", 0.5))),
    # -- Defensive midfielders (5) ----------------------------------------
    _ip("defensive_midfielder", "Defensive Midfielder", "后腰", "后腰", "DM", ("DM",),
        "保护防线、减少盘带与盲目前插的防守中场。",
        tags=("坚守位置", "谨慎"),
        fit_mix=_mix(("pos", "DM", 1.0))),
    _ip("deep_lying_playmaker", "Deep-Lying Playmaker", "拖后组织核心", "拖后核心", "DM", ("DM",),
        "回撤到防线身前组织，承担更多传球风险。",
        tags=("坚守位置", "表现型"),
        fit_mix=_mix(("pos", "DM", 0.5), ("role", "playmaker", 0.5))),
    _ip("box_to_box_midfielder", "Box-To-Box Midfielder", "B2B中场", "B2B中场", "DM", ("DM",),
        "从中场起步，推进至前腰区域并冲击禁区。",
        tags=("前压至前腰", "得分威胁"), side="wide", requires="two_dm",
        fit_mix=_mix(("pos", "DM", 0.5), ("role", "central_midfielder", 0.5))),
    _ip("half_back", "Half Back", "拖后后腰", "拖后后腰", "DM", ("DM",),
        "在组织阶段回撤到中卫之间，形成三中卫。",
        tags=("回撤至中卫", "谨慎"),
        fit_mix=_mix(("pos", "DM", 0.75), ("pos", "DC", 0.25))),
    _ip("box_to_box_playmaker", "Box-To-Box Playmaker", "B2B组织者", "B2B组织者", "DM", ("DM",),
        "从后腰前压至前腰区域，兼具推进与创造。",
        tags=("前压至前腰", "创造力威胁"), side="wide", requires="two_dm",
        fit_mix=_mix(("pos", "DM", 0.4), ("role", "playmaker", 0.4), ("role", "central_midfielder", 0.2))),
    # -- Central midfielders (4 exclusive; 2 shared with AM) --------------
    _ip("central_midfielder", "Central Midfielder", "中前卫", "中前卫", "CM", ("CM",),
        "攻守均衡的中场枢纽。",
        fit_mix=_mix(("pos", "MC", 1.0))),
    _ip("wide_central_midfielder", "Wide Central Midfielder", "边中路中场", "边中路", "CM", ("CM",),
        "从肋部起步，拉向边路寻找空当。",
        tags=("拉边",), side="wide",
        fit_mix=_mix(("pos", "MC", 0.6), ("pos", "ML", 0.4))),
    _ip("channel_midfielder", "Channel Midfielder", "肋部中场", "肋部中场", "CM", ("CM", "AM"),
        "插入中卫与边后卫之间的空当，并制造机会。",
        tags=("肋部穿插", "创造力威胁"),
        fit_mix=_mix(("pos", "MC", 0.5), ("pos", "AMC", 0.5))),
    _ip("midfield_playmaker", "Midfield Playmaker", "中场组织核心", "中场核心", "CM", ("CM",),
        "在中场承担更多传球风险，为队友创造机会。",
        tags=("表现型", "创造力威胁"),
        fit_mix=_mix(("pos", "MC", 0.45), ("role", "playmaker", 0.55))),
    # -- Attacking midfielders (4; 2 shared with CM) ----------------------
    _ip("attacking_midfielder", "Attacking Midfielder", "攻击型中场", "攻击中场", "AM", ("CM", "AM"),
        "在对方防线与中场线之间接球，并威胁球门。",
        tags=("肋部寻空", "得分威胁"),
        fit_mix=_mix(("pos", "AMC", 0.65), ("pos", "MC", 0.35))),
    _ip("advanced_playmaker", "Advanced Playmaker", "前场组织核心", "前场核心", "AM", ("CM", "AM"),
        "在高位肋部接球，承担更多传球风险。",
        tags=("肋部寻空", "表现型"),
        fit_mix=_mix(("pos", "AMC", 0.4), ("role", "playmaker", 0.6))),
    _ip("free_role", "Free Role", "自由人（前场）", "自由人", "AM", ("AM",),
        "拥有最大自由度，回撤、盘带与传球皆可自主。",
        tags=("表现型", "创造力威胁"),
        fit_mix=_mix(("pos", "AMC", 0.4), ("role", "playmaker", 0.6))),
    _ip("second_striker", "Second Striker", "影锋", "影锋", "AM", ("AM",),
        "从前腰位置前插至中锋区域，直接威胁球门。",
        tags=("前压至中锋", "得分威胁"),
        fit_mix=_mix(("pos", "AMC", 0.4), ("role", "striker", 0.6))),
    # -- Wide midfielders and wide attackers (6) --------------------------
    _ip("wide_midfielder", "Wide Midfielder", "边前卫", "边前卫", "WM", ("WM",),
        "在四中场体系中稳守边路，负责传中与覆盖。",
        tags=("坚守位置", "保持宽度"),
        fit_mix=_mix(("pos", "ML", 1.0))),
    _ip("winger", "Winger", "边锋", "边锋", "WAM", ("WM", "WAM"),
        "贴近边线，以盘带和传中制造机会。",
        tags=("保持宽度", "创造力威胁"),
        fit_mix=_mix(("pos", "ML", 0.4), ("role", "winger", 0.6))),
    _ip("playmaking_winger", "Playmaking Winger", "组织型边锋", "组织边锋", "WAM", ("WM", "WAM"),
        "从边路起步，推进阶段内收至中路组织。",
        tags=("内收", "表现型"),
        fit_mix=_mix(("role", "winger", 0.5), ("role", "playmaker", 0.5))),
    _ip("inside_winger", "Inside Winger", "内切边锋", "内切边锋", "WAM", ("WM", "WAM"),
        "从边路内切，在半空间接球并创造机会。",
        tags=("内收", "创造力威胁"),
        fit_mix=_mix(("role", "winger", 0.5), ("role", "playmaker", 0.3), ("pos", "AMC", 0.2))),
    _ip("inside_forward", "Inside Forward", "内锋", "内锋", "WAM", ("WAM",),
        "从边锋位置内切，直接攻击禁区与球门。",
        tags=("内收", "得分威胁"),
        fit_mix=_mix(("pos", "AML", 0.5), ("role", "striker", 0.5))),
    _ip("wide_forward", "Wide Forward", "边路前锋", "边路前锋", "WAM", ("WAM",),
        "保持在边路的高位，以前插和终结威胁球门。",
        tags=("保持宽度", "得分威胁"),
        fit_mix=_mix(("role", "winger", 0.4), ("role", "striker", 0.6))),
    # -- Strikers (6) ------------------------------------------------------
    _ip("deep_lying_forward", "Deep-Lying Forward", "拖后前锋", "拖后前锋", "ST", ("ST",),
        "回撤接球并串联中前场。",
        tags=("回撤接应", "串联进攻"),
        fit_mix=_mix(("pos", "STC", 0.5), ("role", "playmaker", 0.5))),
    _ip("centre_forward", "Centre Forward", "中锋", "中锋", "ST", ("ST",),
        "顶在最前面的经典九号，负责终结。",
        tags=("得分威胁",),
        fit_mix=_mix(("pos", "STC", 1.0))),
    _ip("target_forward", "Target Forward", "站桩中锋", "站桩中锋", "ST", ("ST",),
        "背身对抗、争顶并做球给队友。",
        tags=("顶住防线", "串联进攻"),
        fit_mix=_mix(("pos", "STC", 1.0))),
    _ip("poacher", "Poacher", "抢点前锋", "抢点前锋", "ST", ("ST",),
        "贴近防线，专注在禁区内寻找机会。",
        tags=("顶住防线", "得分威胁"),
        fit_mix=_mix(("pos", "STC", 1.0))),
    _ip("channel_forward", "Channel Forward", "肋部前锋", "肋部前锋", "ST", ("ST",),
        "斜插防线与边路之间的空当，兼具跑动与终结。",
        tags=("肋部穿插", "得分威胁"),
        fit_mix=_mix(("pos", "STC", 0.7), ("pos", "AML", 0.3))),
    _ip("false_nine", "False Nine", "伪九号", "伪九号", "ST", ("ST",),
        "回撤到前腰区域接球，为中场与前锋制造空间。",
        tags=("回撤至前腰", "串联进攻"),
        fit_mix=_mix(("pos", "STC", 0.4), ("role", "playmaker", 0.6))),
)

OUT_OF_POSSESSION_ROLES: tuple[RoleDef, ...] = (
    # -- Goalkeepers (3) ---------------------------------------------------
    _oop("goalkeeper", "Goalkeeper", "门将", "门将", "GK", ("GK",),
         "门线站位与基础扑救。",
         fit_mix=_mix(("pos", "GK", 1.0))),
    _oop("sweeper_keeper", "Sweeper Keeper", "清道夫门将", "清道夫门将", "GK", ("GK",),
         "主动离开门线，出击处理身后球。",
         tags=("出击",), descriptor="主动",
         fit_mix=_mix(("pos", "GK", 1.0))),
    _oop("line_holding_goalkeeper", "Line-Holding Keeper", "固守门线门将", "固守门将", "GK", ("GK",),
         "保持在门线附近，不主动高位出击。",
         tags=("固守门线",), descriptor="反应型", alias="Line-Holding Goalkeeper",
         fit_mix=_mix(("pos", "GK", 1.0))),
    # -- Full-backs (3) ----------------------------------------------------
    _oop("full_back", "Full-Back", "边后卫", "边后卫", "FB", ("FB",),
         "保持基础防守站位。",
         fit_mix=_mix(("pos", "DL", 1.0))),
    _oop("pressing_full_back", "Pressing Full-Back", "压迫型边后卫", "压迫边卫", "FB", ("FB",),
         "前压上抢，触发紧逼更频繁。",
         tags=("前压",), descriptor="积极",
         fit_mix=_mix(("pos", "DL", 0.6), ("role", "full_back", 0.4))),
    _oop("holding_full_back", "Holding Full-Back", "留守型边后卫", "留守边卫", "FB", ("FB",),
         "留守后场，减少上抢。",
         tags=("坚守位置",), descriptor="谨慎",
         fit_mix=_mix(("pos", "DL", 0.6), ("role", "full_back", 0.4))),
    # -- Wing-backs (3) ----------------------------------------------------
    _oop("wing_back", "Wing-Back", "翼卫", "翼卫", "WB", ("WB",),
         "翼卫的基础防守站位。",
         fit_mix=_mix(("pos", "WBL", 1.0))),
    _oop("pressing_wing_back", "Pressing Wing-Back", "压迫型翼卫", "压迫翼卫", "WB", ("WB",),
         "高位前压，积极触发紧逼。",
         tags=("前压",), descriptor="积极",
         fit_mix=_mix(("pos", "WBL", 0.6), ("role", "winger", 0.4))),
    _oop("holding_wing_back", "Holding Wing-Back", "留守型翼卫", "留守翼卫", "WB", ("WB",),
         "回收到防线，减少上抢。",
         tags=("坚守位置",), descriptor="谨慎",
         fit_mix=_mix(("pos", "WBL", 0.6), ("role", "full_back", 0.4))),
    # -- Centre-backs (6) --------------------------------------------------
    _oop("centre_back", "Centre-Back", "中后卫", "中后卫", "CB", ("CB",),
         "基础防守站位与盯人。",
         fit_mix=_mix(("pos", "DC", 1.0))),
    _oop("stopping_centre_back", "Stopping Centre-Back", "上抢中卫", "上抢中卫", "CB", ("CB",),
         "主动前压上抢，更频繁触发紧逼。",
         tags=("上抢",), descriptor="积极",
         fit_mix=_mix(("pos", "DC", 0.7), ("pos", "DM", 0.3))),
    _oop("covering_centre_back", "Covering Centre-Back", "协防中卫", "协防中卫", "CB", ("CB",),
         "留守防线，减少上抢，覆盖队友身后。",
         tags=("坚守位置",), descriptor="谨慎",
         fit_mix=_mix(("pos", "DC", 0.8), ("role", "centre_back", 0.2))),
    _oop("wide_centre_back", "Wide Centre-Back", "外侧中卫", "外侧中卫", "CB", ("CB",),
         "三中卫体系外侧中卫的基础防守。",
         requires="wide_cb",
         fit_mix=_mix(("pos", "DC", 0.6), ("role", "full_back", 0.4))),
    _oop("stopping_wide_centre_back", "Stopping Wide Centre-Back", "上抢外侧中卫", "上抢外中卫", "CB", ("CB",),
         "外侧中卫主动上抢。",
         tags=("上抢",), descriptor="积极", requires="wide_cb",
         fit_mix=_mix(("pos", "DC", 0.6), ("role", "full_back", 0.2), ("pos", "DM", 0.2))),
    _oop("covering_wide_centre_back", "Covering Wide Centre-Back", "协防外侧中卫", "协防外中卫", "CB", ("CB",),
         "外侧中卫留守并覆盖边路身后。",
         tags=("坚守位置",), descriptor="谨慎", requires="wide_cb",
         fit_mix=_mix(("pos", "DC", 0.7), ("role", "full_back", 0.3))),
    # -- Defensive midfielders (5) ----------------------------------------
    _oop("defensive_midfielder", "Defensive Midfielder", "后腰", "后腰", "DM", ("DM",),
         "保护防线身前的核心区域。",
         fit_mix=_mix(("pos", "DM", 1.0))),
    _oop("dropping_defensive_midfielder", "Dropping Defensive Midfielder", "回撤后腰", "回撤后腰", "DM", ("DM",),
         "在防守时回撤到中卫之间。",
         tags=("回撤至中卫",),
         fit_mix=_mix(("pos", "DM", 0.75), ("pos", "DC", 0.25))),
    _oop("pressing_defensive_midfielder", "Pressing Defensive Midfielder", "压迫型后腰", "压迫后腰", "DM", ("DM",),
         "从后腰位置前压，积极触发紧逼（双后腰形态）。",
         tags=("前压",), requires="two_dm", descriptor="积极",
         fit_mix=_mix(("pos", "DM", 0.5), ("pos", "MC", 0.5))),
    _oop("screening_defensive_midfielder", "Screening Defensive Midfielder", "屏障型后腰", "屏障后腰", "DM", ("DM",),
         "站在中路切断传球线路，减少上抢。",
         tags=("坚守位置",), descriptor="谨慎",
         fit_mix=_mix(("pos", "DM", 0.8), ("role", "defensive_midfielder", 0.2))),
    _oop("wide_covering_defensive_midfielder", "Wide Covering Defensive Midfielder", "补边后腰", "补边后腰", "DM", ("DM",),
         "横向移动保护边路与边后卫身后（双后腰形态）。",
         tags=("覆盖边路",), side="wide", requires="two_dm",
         fit_mix=_mix(("pos", "DM", 0.6), ("pos", "MC", 0.4))),
    # -- Central midfielders (4) ------------------------------------------
    _oop("central_midfielder", "Central Midfielder", "中前卫", "中前卫", "CM", ("CM",),
         "中场基础防守站位。",
         fit_mix=_mix(("pos", "MC", 1.0))),
    _oop("pressing_central_midfielder", "Pressing Central Midfielder", "压迫型中前卫", "压迫中场", "CM", ("CM",),
         "从中场前压，更频繁触发紧逼。",
         tags=("前压",), descriptor="积极",
         fit_mix=_mix(("pos", "MC", 0.6), ("pos", "DM", 0.4))),
    _oop("screening_central_midfielder", "Screening Central Midfielder", "屏障型中前卫", "屏障中场", "CM", ("CM",),
         "留在中场切断传球线路，减少上抢。",
         tags=("坚守位置",), descriptor="谨慎",
         fit_mix=_mix(("pos", "MC", 0.6), ("pos", "DM", 0.4))),
    _oop("wide_covering_central_midfielder", "Wide Covering Central Midfielder", "补边中前卫", "补边中场", "CM", ("CM",),
         "横向覆盖边路，为边后卫提供保护（左右中前卫）。",
         tags=("覆盖边路",), side="wide",
         fit_mix=_mix(("pos", "MC", 0.5), ("pos", "ML", 0.5))),
    # -- Wide midfielders (3) ---------------------------------------------
    _oop("wide_midfielder", "Wide Midfielder", "边前卫", "边前卫", "WM", ("WM",),
         "边前卫的基础防守站位。",
         fit_mix=_mix(("pos", "ML", 1.0))),
    _oop("tracking_wide_midfielder", "Tracking Wide Midfielder", "回追边前卫", "回追边前卫", "WM", ("WM",),
         "积极回追，协助边路防守。",
         tags=("回追", "协助防守"),
         fit_mix=_mix(("pos", "ML", 0.6), ("role", "full_back", 0.4))),
    _oop("wide_outlet_wide_midfielder", "Wide Outlet Wide Midfielder", "出球边前卫", "出球边前卫", "WM", ("WM",),
         "留在高位准备反击，较少回防。",
         tags=("留在高位", "反击"),
         fit_mix=_mix(("pos", "ML", 0.5), ("role", "winger", 0.5))),
    # -- Wide attackers (4) -----------------------------------------------
    _oop("winger", "Winger", "边锋", "边锋", "WAM", ("WAM",),
         "边锋的基础防守站位。",
         fit_mix=_mix(("pos", "AML", 1.0))),
    _oop("tracking_winger", "Tracking Winger", "回追边锋", "回追边锋", "WAM", ("WAM",),
         "回追协助边路防守。",
         tags=("回追", "协助防守"),
         fit_mix=_mix(("pos", "AML", 0.5), ("role", "winger", 0.3), ("role", "full_back", 0.2))),
    _oop("inside_outlet_winger", "Inside Outlet Winger", "内切出球点边锋", "内切出球边锋", "WAM", ("WAM",),
         "留在高位并内切，等待反击。",
         tags=("留在高位", "反击"),
         fit_mix=_mix(("pos", "AML", 0.6), ("role", "playmaker", 0.4))),
    _oop("wide_outlet_winger", "Wide Outlet Winger", "边路出球点边锋", "边路出球边锋", "WAM", ("WAM",),
         "留在边路高位，等待反击。",
         tags=("留在高位", "反击"),
         fit_mix=_mix(("role", "winger", 0.6), ("pos", "AML", 0.4))),
    # -- Attacking midfielders (4) ----------------------------------------
    _oop("attacking_midfielder", "Attacking Midfielder", "攻击型中场", "攻击中场", "AM", ("AM",),
         "前腰的基础防守站位。",
         fit_mix=_mix(("pos", "AMC", 1.0))),
    _oop("tracking_attacking_midfielder", "Tracking Attacking Midfielder", "回追前腰", "回追前腰", "AM", ("AM",),
         "回追协助中场防守。",
         tags=("回追", "协助防守"),
         fit_mix=_mix(("pos", "AMC", 0.5), ("pos", "MC", 0.5))),
    _oop("central_outlet_attacking_midfielder", "Central Outlet Attacking Midfielder", "中路出球点前腰", "中路出球前腰", "AM", ("AM",),
         "留在中路高位，等待反击。",
         tags=("留在高位", "反击"),
         fit_mix=_mix(("pos", "AMC", 0.7), ("role", "striker", 0.3))),
    _oop("splitting_outlet_attacking_midfielder", "Splitting Outlet Attacking Midfielder", "分边出球点前腰", "分边出球前腰", "AM", ("AM",),
         "双前腰形态下留在高位并向两侧分散，等待反击。",
         tags=("留在高位", "反击"), side="wide", requires="two_am",
         fit_mix=_mix(("pos", "AMC", 0.6), ("role", "striker", 0.4))),
    # -- Strikers (4) ------------------------------------------------------
    _oop("centre_forward", "Centre Forward", "中锋", "中锋", "ST", ("ST",),
         "中锋的基础防守站位（通常留在前场）。",
         fit_mix=_mix(("pos", "STC", 1.0))),
    _oop("tracking_centre_forward", "Tracking Centre Forward", "回追中锋", "回追中锋", "ST", ("ST",),
         "从前场回追，协助防守。",
         tags=("回追", "协助防守"),
         fit_mix=_mix(("pos", "STC", 0.6), ("pos", "AMC", 0.4))),
    _oop("central_outlet_centre_forward", "Central Outlet Centre Forward", "中路出球点中锋", "中路出球中锋", "ST", ("ST",),
         "留在中路高位，作为反击支点。",
         tags=("留在高位", "反击"),
         fit_mix=_mix(("pos", "STC", 1.0))),
    _oop("splitting_outlet_centre_forward", "Splitting Outlet Centre Forward", "分边出球点中锋", "分边出球中锋", "ST", ("ST",),
         "双中锋形态下留在高位并拉向两侧，等待反击。",
         tags=("留在高位", "反击"), side="wide", requires="two_st",
         fit_mix=_mix(("pos", "STC", 1.0))),
)

ROLES: tuple[RoleDef, ...] = IN_POSSESSION_ROLES + OUT_OF_POSSESSION_ROLES
ROLE_BY_KEY = {role.key: role for role in ROLES}

assert len(IN_POSSESSION_ROLES) == 40
assert len(OUT_OF_POSSESSION_ROLES) == 39
assert len(ROLE_BY_KEY) == len(ROLES)


@dataclass(frozen=True)
class FormationSlotDef:
    id: str
    position: str
    slot_group: str
    side: str
    line: str
    x: float
    y: float


@dataclass(frozen=True)
class FormationDef:
    id: str
    name: str
    subtitle: str
    family: str
    description: str
    slots: tuple[FormationSlotDef, ...]


def _slot(
    id: str,
    position: str,
    slot_group: str,
    side: str,
    line: str,
    x: float,
    y: float,
) -> FormationSlotDef:
    return FormationSlotDef(id=id, position=position, slot_group=slot_group,
                            side=side, line=line, x=x, y=y)


def _formation(
    id: str,
    name: str,
    subtitle: str,
    family: str,
    description: str,
    slots: tuple[FormationSlotDef, ...],
) -> FormationDef:
    assert len(slots) == 11, f"{id} must have 11 slots"
    assert len({slot.id for slot in slots}) == 11, f"{id} has duplicate slot ids"
    return FormationDef(id=id, name=name, subtitle=subtitle, family=family,
                        description=description, slots=slots)


def _gk() -> FormationSlotDef:
    return _slot("GK", "GK", "GK", "center", "goalkeeper", 50, 90)


# Back four used by several shapes (full-backs, two centre-backs).
def _back4(y_fb: float = 71.5, y_cb: float = 75) -> tuple[FormationSlotDef, ...]:
    return (
        _slot("DL", "DL", "FB", "left", "defence", 15, y_fb),
        _slot("DCL", "DC", "CB", "left", "defence", 37.5, y_cb),
        _slot("DCR", "DC", "CB", "right", "defence", 62.5, y_cb),
        _slot("DR", "DR", "FB", "right", "defence", 85, y_fb),
    )


# Back three with wing-backs; x/y follow the FM26 preset geometry.
def _back3_wb(y_cb: float = 75, y_wb: float = 65.25) -> tuple[FormationSlotDef, ...]:
    return (
        _slot("DCL", "DC", "CB", "left", "defence", 25, y_cb),
        _slot("DC", "DC", "CB", "center", "defence", 50, y_cb),
        _slot("DCR", "DC", "CB", "right", "defence", 75, y_cb),
        _slot("WBL", "WBL", "WB", "left", "defence", 15, y_wb),
        _slot("WBR", "WBR", "WB", "right", "defence", 85, y_wb),
    )


FM26_PRESET_FORMATIONS: tuple[FormationDef, ...] = (
    _formation(
        "fm26_3_2_4_1", "3-2-4-1", "FM26/27 预设", "fm26",
        "三中卫 + 双后腰，两名边锋拉开宽度，两名前腰在肋部游弋，单中锋压顶。",
        (
            _gk(),
            _slot("DCL", "DC", "CB", "left", "defence", 25, 72.5),
            _slot("DC", "DC", "CB", "center", "defence", 50, 72.5),
            _slot("DCR", "DC", "CB", "right", "defence", 75, 72.5),
            _slot("DMCL", "DM", "DM", "left", "midfield", 37.5, 57.5),
            _slot("DMCR", "DM", "DM", "right", "midfield", 62.5, 57.5),
            _slot("AML", "AML", "WAM", "left", "attack", 15, 27.5),
            _slot("AMCL", "AMC", "AM", "left", "attack", 37.5, 32.5),
            _slot("AMCR", "AMC", "AM", "right", "attack", 62.5, 32.5),
            _slot("AMR", "AMR", "WAM", "right", "attack", 85, 27.5),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "fm26_4_2_2_2_am_narrow", "4-2-2-2 AM Narrow", "FM26/27 预设", "fm26",
        "四后卫 + 双后腰，两名前腰收窄站位，双中锋在前场形成搭档。",
        (
            _gk(),
            _slot("DL", "DL", "FB", "left", "defence", 15, 75),
            _slot("DCL", "DC", "CB", "left", "defence", 37.5, 75),
            _slot("DCR", "DC", "CB", "right", "defence", 62.5, 75),
            _slot("DR", "DR", "FB", "right", "defence", 85, 75),
            _slot("DMCL", "DM", "DM", "left", "midfield", 37.5, 60),
            _slot("DMCR", "DM", "DM", "right", "midfield", 62.5, 60),
            _slot("AMCL", "AMC", "AM", "left", "attack", 25, 35),
            _slot("AMCR", "AMC", "AM", "right", "attack", 75, 35),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 20),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 20),
        ),
    ),
    _formation(
        "fm26_4_2_3_1_dm_wide", "4-2-3-1 DM Wide", "FM26/27 预设", "fm26",
        "现代经典：双后腰保护，边锋拉开宽度，前腰连接单中锋。",
        (
            _gk(),
            *_back4(),
            _slot("DML", "DM", "DM", "left", "midfield", 37.5, 60),
            _slot("DMR", "DM", "DM", "right", "midfield", 62.5, 60),
            _slot("AML", "AML", "WAM", "left", "attack", 15, 30),
            _slot("AMC", "AMC", "AM", "center", "attack", 50, 32.5),
            _slot("AMR", "AMR", "WAM", "right", "attack", 85, 30),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "fm26_4_4_2_diamond_narrow", "4-4-2 Diamond Narrow", "FM26/27 预设", "fm26",
        "菱形中场：单后腰、双中前卫、前腰，双中锋负责终结。",
        (
            _gk(),
            *_back4(),
            _slot("DM", "DM", "DM", "center", "midfield", 50, 57.5),
            _slot("MCL", "MC", "CM", "left", "midfield", 37.5, 45),
            _slot("MCR", "MC", "CM", "right", "midfield", 62.5, 45),
            _slot("AMC", "AMC", "AM", "center", "attack", 50, 32.5),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 20),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 20),
        ),
    ),
    _formation(
        "fm26_4_2_4_dm_wide", "4-2-4 DM Wide", "FM26/27 预设", "fm26",
        "激进的双后腰 + 双边锋 + 双中锋，用人数压满前场。",
        (
            _gk(),
            *_back4(),
            _slot("DML", "DM", "DM", "left", "midfield", 37.5, 57.5),
            _slot("DMR", "DM", "DM", "right", "midfield", 62.5, 57.5),
            _slot("AML", "AML", "WAM", "left", "attack", 10, 35),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 20),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 20),
            _slot("AMR", "AMR", "WAM", "right", "attack", 90, 35),
        ),
    ),
    _formation(
        "fm26_4_2_2_2_dm_wide", "4-2-2-2 DM Wide", "FM26/27 预设", "fm26",
        "平行 4-4-2 的现代形态：双后腰坐镇，两名边锋在肋部接球，双中锋。",
        (
            _gk(),
            *_back4(74, 77.5),
            _slot("DML", "DM", "DM", "left", "midfield", 37.5, 60),
            _slot("DMR", "DM", "DM", "right", "midfield", 62.5, 60),
            _slot("AML", "AML", "WAM", "left", "attack", 15, 40),
            _slot("AMR", "AMR", "WAM", "right", "attack", 85, 40),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 22.5),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 22.5),
        ),
    ),
    _formation(
        "fm26_4_3_2_1_dm_narrow", "4-3-2-1 DM Narrow", "FM26/27 预设", "fm26",
        "圣诞树：单后腰 + 双中前卫，两名前腰在窄位支援单中锋。",
        (
            _gk(),
            *_back4(),
            _slot("DM", "DM", "DM", "center", "midfield", 50, 57.5),
            _slot("MCL", "MC", "CM", "left", "midfield", 37.5, 45),
            _slot("MCR", "MC", "CM", "right", "midfield", 62.5, 45),
            _slot("AMCL", "AMC", "AM", "left", "attack", 25, 32.5),
            _slot("AMCR", "AMC", "AM", "right", "attack", 75, 32.5),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "fm26_5_2_1_2_dm_wb", "5-2-1-2 DM WB", "FM26/27 预设", "fm26",
        "五后卫 + 双后腰 + 前腰 + 双中锋，翼卫提供宽度。",
        (
            _gk(),
            *_back3_wb(),
            _slot("DMCL", "DM", "DM", "left", "midfield", 37.5, 57.5),
            _slot("DMCR", "DM", "DM", "right", "midfield", 62.5, 57.5),
            _slot("AMC", "AMC", "AM", "center", "attack", 50, 32.5),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 20),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 20),
        ),
    ),
    _formation(
        "fm26_3_4_3_dm_narrow", "3-4-3 DM Narrow", "FM26/27 预设", "fm26",
        "三中卫 + 双后腰 + 翼卫，两名前腰收窄站在单中锋身后。",
        (
            _gk(),
            *_back3_wb(),
            _slot("DMCL", "DM", "DM", "left", "midfield", 37.5, 57.5),
            _slot("DMCR", "DM", "DM", "right", "midfield", 62.5, 57.5),
            _slot("AMCL", "AMC", "AM", "left", "attack", 37.5, 32.5),
            _slot("AMCR", "AMC", "AM", "right", "attack", 62.5, 32.5),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "fm26_3_4_3_dm_wide", "3-4-3 DM Wide", "FM26/27 预设", "fm26",
        "三中卫 + 双后腰 + 翼卫，两名边锋拉开宽度，单中锋居中。",
        (
            _gk(),
            *_back3_wb(),
            _slot("DMCL", "DM", "DM", "left", "midfield", 37.5, 57.5),
            _slot("DMCR", "DM", "DM", "right", "midfield", 62.5, 57.5),
            _slot("AML", "AML", "WAM", "left", "attack", 15, 32.5),
            _slot("AMR", "AMR", "WAM", "right", "attack", 85, 32.5),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "fm26_5_1_2_2_dm_wb", "5-1-2-2 DM WB", "FM26/27 预设", "fm26",
        "五后卫：单后腰、双中前卫、双中锋，靠翼卫前插制造宽度。",
        (
            _gk(),
            *_back3_wb(),
            _slot("DM", "DM", "DM", "center", "midfield", 50, 57.5),
            _slot("MCL", "MC", "CM", "left", "midfield", 37.5, 45),
            _slot("MCR", "MC", "CM", "right", "midfield", 62.5, 45),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 20),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 20),
        ),
    ),
    _formation(
        "fm26_4_3_3_dm_wide", "4-3-3 DM Wide", "FM26/27 预设", "fm26",
        "单后腰 + 双中前卫，两名边锋从肋部内切，单中锋居中。",
        (
            _gk(),
            *_back4(),
            _slot("DM", "DM", "DM", "center", "midfield", 50, 57.5),
            _slot("MCL", "MC", "CM", "left", "midfield", 37.5, 45),
            _slot("MCR", "MC", "CM", "right", "midfield", 62.5, 45),
            _slot("AML", "AML", "WAM", "left", "attack", 20, 32.5),
            _slot("AMR", "AMR", "WAM", "right", "attack", 80, 32.5),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
)

CLASSIC_FORMATIONS: tuple[FormationDef, ...] = (
    _formation(
        "classic_4_4_2", "4-4-2", "经典平行中场", "classic",
        "两翼齐飞的传统 4-4-2：四中场平行站位，双中锋一高一快。",
        (
            _gk(),
            *_back4(72, 76),
            _slot("ML", "ML", "WM", "left", "midfield", 15, 50),
            _slot("MCL", "MC", "CM", "left", "midfield", 37.5, 52),
            _slot("MCR", "MC", "CM", "right", "midfield", 62.5, 52),
            _slot("MR", "MR", "WM", "right", "midfield", 85, 50),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 22),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 22),
        ),
    ),
    _formation(
        "classic_4_3_3", "4-3-3", "经典三中场", "classic",
        "三名中前卫呈倒三角，两名边锋拉开宽度，单中锋居中。",
        (
            _gk(),
            *_back4(72, 76),
            _slot("MCL", "MC", "CM", "left", "midfield", 30, 52),
            _slot("MC", "MC", "CM", "center", "midfield", 50, 49),
            _slot("MCR", "MC", "CM", "right", "midfield", 70, 52),
            _slot("AML", "AML", "WAM", "left", "attack", 15, 29),
            _slot("AMR", "AMR", "WAM", "right", "attack", 85, 29),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "classic_4_1_4_1", "4-1-4-1", "单后腰四中场", "classic",
        "单后腰保护防线，四名中场形成第二道屏障，单中锋突前。",
        (
            _gk(),
            *_back4(72, 76),
            _slot("DM", "DM", "DM", "center", "midfield", 50, 60),
            _slot("ML", "ML", "WM", "left", "midfield", 15, 46),
            _slot("MCL", "MC", "CM", "left", "midfield", 37.5, 47),
            _slot("MCR", "MC", "CM", "right", "midfield", 62.5, 47),
            _slot("MR", "MR", "WM", "right", "midfield", 85, 46),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "classic_4_4_1_1", "4-4-1-1", "双前锋错位", "classic",
        "平行四中场身前安排一名前腰，支援单中锋；无球时可回撤为中场屏障。",
        (
            _gk(),
            *_back4(72, 76),
            _slot("ML", "ML", "WM", "left", "midfield", 15, 50),
            _slot("MCL", "MC", "CM", "left", "midfield", 37.5, 52),
            _slot("MCR", "MC", "CM", "right", "midfield", 62.5, 52),
            _slot("MR", "MR", "WM", "right", "midfield", 85, 50),
            _slot("AMC", "AMC", "AM", "center", "attack", 50, 34),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "classic_4_1_2_1_2_wide", "4-1-2-1-2 Wide", "宽菱形", "classic",
        "单后腰 + 双中前卫 + 前腰，两名边前卫提供宽度，双中锋终结。",
        (
            _gk(),
            *_back4(72, 76),
            _slot("DM", "DM", "DM", "center", "midfield", 50, 61),
            _slot("ML", "ML", "WM", "left", "midfield", 15, 47),
            _slot("MR", "MR", "WM", "right", "midfield", 85, 47),
            _slot("AMC", "AMC", "AM", "center", "attack", 50, 35),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 20),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 20),
        ),
    ),
    _formation(
        "classic_4_3_1_2", "4-3-1-2 Narrow", "窄位三中场", "classic",
        "三中前卫 + 前腰在中路堆叠，双中锋负责最后一击；需要边后卫提供宽度。",
        (
            _gk(),
            *_back4(72, 76),
            _slot("MCL", "MC", "CM", "left", "midfield", 27.5, 52),
            _slot("MC", "MC", "CM", "center", "midfield", 50, 55),
            _slot("MCR", "MC", "CM", "right", "midfield", 72.5, 52),
            _slot("AMC", "AMC", "AM", "center", "attack", 50, 35),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 20),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 20),
        ),
    ),
    _formation(
        "classic_4_1_3_2", "4-1-3-2", "单后腰三中场", "classic",
        "单后腰身后保护，三名中前卫整体前移，双中锋压上。",
        (
            _gk(),
            *_back4(72, 76),
            _slot("DM", "DM", "DM", "center", "midfield", 50, 61),
            _slot("MCL", "MC", "CM", "left", "midfield", 27.5, 46),
            _slot("MC", "MC", "CM", "center", "midfield", 50, 44),
            _slot("MCR", "MC", "CM", "right", "midfield", 72.5, 46),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 20),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 20),
        ),
    ),
    _formation(
        "classic_4_1_2_3", "4-1-2-3", "单后腰双前腰", "classic",
        "单后腰 + 双中前卫 + 双边锋 + 单中锋的三层结构，攻守层次清晰。",
        (
            _gk(),
            *_back4(71.5, 75),
            _slot("DM", "DM", "DM", "center", "midfield", 50, 58),
            _slot("MCL", "MC", "CM", "left", "midfield", 37.5, 46),
            _slot("MCR", "MC", "CM", "right", "midfield", 62.5, 46),
            _slot("AML", "AML", "WAM", "left", "attack", 17.5, 30),
            _slot("AMR", "AMR", "WAM", "right", "attack", 82.5, 30),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "classic_4_1_1_3_1", "4-1-1-3-1", "高位三攻击手", "classic",
        "单后腰 + 单中前卫，三人攻击线分布在两个边锋与前腰，单中锋。",
        (
            _gk(),
            *_back4(71.5, 75),
            _slot("DM", "DM", "DM", "center", "midfield", 50, 60),
            _slot("MC", "MC", "CM", "center", "midfield", 50, 46),
            _slot("AML", "AML", "WAM", "left", "attack", 15, 32),
            _slot("AMC", "AMC", "AM", "center", "attack", 50, 34),
            _slot("AMR", "AMR", "WAM", "right", "attack", 85, 32),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "classic_3_5_2", "3-5-2", "翼卫五中场", "classic",
        "三中卫 + 双翼卫 + 三中前卫，五人中场压制，双中锋抢点。",
        (
            _gk(),
            _slot("DCL", "DC", "CB", "left", "defence", 25, 76),
            _slot("DC", "DC", "CB", "center", "defence", 50, 78),
            _slot("DCR", "DC", "CB", "right", "defence", 75, 76),
            _slot("WBL", "WBL", "WB", "left", "midfield", 12, 56),
            _slot("MCL", "MC", "CM", "left", "midfield", 32.5, 50),
            _slot("MC", "MC", "CM", "center", "midfield", 50, 47),
            _slot("MCR", "MC", "CM", "right", "midfield", 67.5, 50),
            _slot("WBR", "WBR", "WB", "right", "midfield", 88, 56),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 21),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 21),
        ),
    ),
    _formation(
        "classic_3_5_1_1", "3-5-1-1", "翼卫 + 前腰", "classic",
        "三中卫 + 五中场，前腰在单中锋身后串联，适合控球与反抢。",
        (
            _gk(),
            _slot("DCL", "DC", "CB", "left", "defence", 25, 76),
            _slot("DC", "DC", "CB", "center", "defence", 50, 78),
            _slot("DCR", "DC", "CB", "right", "defence", 75, 76),
            _slot("WBL", "WBL", "WB", "left", "midfield", 12, 55),
            _slot("MCL", "MC", "CM", "left", "midfield", 32.5, 50),
            _slot("MC", "MC", "CM", "center", "midfield", 50, 47),
            _slot("MCR", "MC", "CM", "right", "midfield", 67.5, 50),
            _slot("WBR", "WBR", "WB", "right", "midfield", 88, 55),
            _slot("AMC", "AMC", "AM", "center", "attack", 50, 34),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "classic_3_4_1_2", "3-4-1-2", "翼卫 + 双中锋", "classic",
        "三中卫与翼卫提供后场宽度，双中前卫 + 前腰 + 双中锋在中路制造人数优势。",
        (
            _gk(),
            _slot("DCL", "DC", "CB", "left", "defence", 25, 76),
            _slot("DC", "DC", "CB", "center", "defence", 50, 78),
            _slot("DCR", "DC", "CB", "right", "defence", 75, 76),
            _slot("WBL", "WBL", "WB", "left", "midfield", 12, 54),
            _slot("MCL", "MC", "CM", "left", "midfield", 37.5, 49),
            _slot("MCR", "MC", "CM", "right", "midfield", 62.5, 49),
            _slot("WBR", "WBR", "WB", "right", "midfield", 88, 54),
            _slot("AMC", "AMC", "AM", "center", "attack", 50, 34),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 20),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 20),
        ),
    ),
    _formation(
        "classic_3_4_3", "3-4-3", "翼卫 + 双边锋", "classic",
        "三中卫 + 双中前卫 + 双翼卫，两名边锋与前腰式站位拉开宽度。",
        (
            _gk(),
            _slot("DCL", "DC", "CB", "left", "defence", 25, 76),
            _slot("DC", "DC", "CB", "center", "defence", 50, 78),
            _slot("DCR", "DC", "CB", "right", "defence", 75, 76),
            _slot("WBL", "WBL", "WB", "left", "midfield", 12, 54),
            _slot("MCL", "MC", "CM", "left", "midfield", 37.5, 49),
            _slot("MCR", "MC", "CM", "right", "midfield", 62.5, 49),
            _slot("WBR", "WBR", "WB", "right", "midfield", 88, 54),
            _slot("AML", "AML", "WAM", "left", "attack", 20, 30),
            _slot("AMR", "AMR", "WAM", "right", "attack", 80, 30),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "classic_3_2_3_2", "3-2-3-2", "双后腰 + 三前腰", "classic",
        "三中卫身前双后腰，三名前腰一字排开支援双中锋。",
        (
            _gk(),
            _slot("DCL", "DC", "CB", "left", "defence", 25, 76),
            _slot("DC", "DC", "CB", "center", "defence", 50, 78),
            _slot("DCR", "DC", "CB", "right", "defence", 75, 76),
            _slot("DML", "DM", "DM", "left", "midfield", 37.5, 60),
            _slot("DMR", "DM", "DM", "right", "midfield", 62.5, 60),
            _slot("AMCL", "AMC", "AM", "left", "attack", 25, 36),
            _slot("AMC", "AMC", "AM", "center", "attack", 50, 34),
            _slot("AMCR", "AMC", "AM", "right", "attack", 75, 36),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 20),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 20),
        ),
    ),
    _formation(
        "classic_3_2_2_3", "3-2-2-3", "三中卫三前锋", "classic",
        "三中卫 + 双后腰 + 双前腰 + 三前锋，用极端前场人数制造错位。",
        (
            _gk(),
            _slot("DCL", "DC", "CB", "left", "defence", 25, 76),
            _slot("DC", "DC", "CB", "center", "defence", 50, 78),
            _slot("DCR", "DC", "CB", "right", "defence", 75, 76),
            _slot("DMCL", "DM", "DM", "left", "midfield", 37.5, 60),
            _slot("DMCR", "DM", "DM", "right", "midfield", 62.5, 60),
            _slot("AMCL", "AMC", "AM", "left", "attack", 35, 38),
            _slot("AMCR", "AMC", "AM", "right", "attack", 65, 38),
            _slot("AML", "AML", "WAM", "left", "attack", 12, 28),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
            _slot("AMR", "AMR", "WAM", "right", "attack", 88, 28),
        ),
    ),
    _formation(
        "classic_3_3_3_1", "3-3-3-1", "三中卫三中场", "classic",
        "三中卫、三中前卫、三名攻击手与单中锋，肋部人数密集。",
        (
            _gk(),
            _slot("DCL", "DC", "CB", "left", "defence", 25, 76),
            _slot("DC", "DC", "CB", "center", "defence", 50, 78),
            _slot("DCR", "DC", "CB", "right", "defence", 75, 76),
            _slot("MCL", "MC", "CM", "left", "midfield", 27.5, 52),
            _slot("MC", "MC", "CM", "center", "midfield", 50, 50),
            _slot("MCR", "MC", "CM", "right", "midfield", 72.5, 52),
            _slot("AML", "AML", "WAM", "left", "attack", 17.5, 32),
            _slot("AMC", "AMC", "AM", "center", "attack", 50, 33),
            _slot("AMR", "AMR", "WAM", "right", "attack", 82.5, 32),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
    _formation(
        "classic_5_3_2", "5-3-2", "五后卫稳守", "classic",
        "五后卫把翼卫压回防线，三中前卫 + 双中锋，适合稳守反击。",
        (
            _gk(),
            _slot("DCL", "DC", "CB", "left", "defence", 25, 78),
            _slot("DC", "DC", "CB", "center", "defence", 50, 80),
            _slot("DCR", "DC", "CB", "right", "defence", 75, 78),
            _slot("WBL", "WBL", "WB", "left", "defence", 12, 67),
            _slot("WBR", "WBR", "WB", "right", "defence", 88, 67),
            _slot("MCL", "MC", "CM", "left", "midfield", 30, 50),
            _slot("MC", "MC", "CM", "center", "midfield", 50, 47),
            _slot("MCR", "MC", "CM", "right", "midfield", 70, 50),
            _slot("STL", "STC", "ST", "left", "attack", 37.5, 21),
            _slot("STR", "STC", "ST", "right", "attack", 62.5, 21),
        ),
    ),
    _formation(
        "classic_5_4_1", "5-4-1", "五后卫四中场", "classic",
        "五后卫 + 四中场压缩空间，单中锋等待反击。",
        (
            _gk(),
            _slot("DCL", "DC", "CB", "left", "defence", 25, 79),
            _slot("DC", "DC", "CB", "center", "defence", 50, 81),
            _slot("DCR", "DC", "CB", "right", "defence", 75, 79),
            _slot("WBL", "WBL", "WB", "left", "defence", 12, 68),
            _slot("WBR", "WBR", "WB", "right", "defence", 88, 68),
            _slot("ML", "ML", "WM", "left", "midfield", 15, 49),
            _slot("MCL", "MC", "CM", "left", "midfield", 37.5, 50),
            _slot("MCR", "MC", "CM", "right", "midfield", 62.5, 50),
            _slot("MR", "MR", "WM", "right", "midfield", 85, 49),
            _slot("STC", "STC", "ST", "center", "attack", 50, 20),
        ),
    ),
)

FORMATIONS: tuple[FormationDef, ...] = FM26_PRESET_FORMATIONS + CLASSIC_FORMATIONS
FORMATION_BY_ID = {formation.id: formation for formation in FORMATIONS}

assert len(FM26_PRESET_FORMATIONS) == 12
assert len(CLASSIC_FORMATIONS) == 18
assert len(FORMATION_BY_ID) == len(FORMATIONS)

DEFAULT_ROLE_KEYS: dict[str, tuple[str, str]] = {
    "GK": ("ip:goalkeeper", "oop:goalkeeper"),
    "FB": ("ip:full_back", "oop:full_back"),
    "WB": ("ip:wing_back", "oop:wing_back"),
    "CB": ("ip:centre_back", "oop:centre_back"),
    "DM": ("ip:defensive_midfielder", "oop:defensive_midfielder"),
    "CM": ("ip:central_midfielder", "oop:central_midfielder"),
    "WM": ("ip:wide_midfielder", "oop:wide_midfielder"),
    "WAM": ("ip:winger", "oop:winger"),
    "AM": ("ip:attacking_midfielder", "oop:attacking_midfielder"),
    "ST": ("ip:centre_forward", "oop:centre_forward"),
}


def _slot_group_counts(formation: FormationDef) -> dict[str, int]:
    counts: dict[str, int] = {}
    for slot in formation.slots:
        counts[slot.slot_group] = counts.get(slot.slot_group, 0) + 1
    return counts


def role_allowed_for_slot(
    role: RoleDef, slot: FormationSlotDef, counts: dict[str, int]
) -> bool:
    if slot.slot_group not in role.slots:
        return False
    if role.side == "wide" and slot.side == "center":
        return False
    if role.requires == "two_dm":
        if counts.get("DM", 0) < 2:
            return False
    elif role.requires == "two_am":
        if counts.get("AM", 0) < 2:
            return False
    elif role.requires == "two_st":
        if counts.get("ST", 0) < 2:
            return False
    elif role.requires == "wide_cb":
        if (
            counts.get("CB", 0) < 3
            or slot.slot_group != "CB"
            or slot.side == "center"
        ):
            return False
    return True


def allowed_roles_for_formation(
    formation: FormationDef, phase: str
) -> dict[str, list[str]]:
    counts = _slot_group_counts(formation)
    phase_roles = [role for role in ROLES if role.phase == phase]
    return {
        slot.id: [
            role.key
            for role in phase_roles
            if role_allowed_for_slot(role, slot, counts)
        ]
        for slot in formation.slots
    }


def _formation_payload(formation: FormationDef) -> dict[str, object]:
    ip_roles = allowed_roles_for_formation(formation, PHASE_IP)
    oop_roles = allowed_roles_for_formation(formation, PHASE_OOP)
    counts = _slot_group_counts(formation)
    slots: list[dict[str, object]] = []
    for slot in formation.slots:
        default_ip, default_oop = DEFAULT_ROLE_KEYS[slot.slot_group]
        slots.append(
            {
                "id": slot.id,
                "position": slot.position,
                "slot_group": slot.slot_group,
                "slot_group_label": SLOT_GROUP_LABELS[slot.slot_group],
                "side": slot.side,
                "line": slot.line,
                "x": slot.x,
                "y": slot.y,
                "default_ip_role": default_ip,
                "default_oop_role": default_oop,
                "allowed_ip_roles": ip_roles[slot.id],
                "allowed_oop_roles": oop_roles[slot.id],
            }
        )
    return {
        "id": formation.id,
        "name": formation.name,
        "subtitle": formation.subtitle,
        "family": formation.family,
        "family_label": "FM26/27 预设" if formation.family == "fm26" else "经典扩展",
        "description": formation.description,
        "shape": counts,
        "slots": slots,
    }


def _role_payload(role: RoleDef) -> dict[str, object]:
    return {
        "key": role.key,
        "name": role.name,
        "name_zh": role.name_zh,
        "short_zh": role.short_zh,
        "phase": role.phase,
        "phase_label": "有球职责" if role.phase == PHASE_IP else "无球职责",
        "group": role.group,
        "group_label": SLOT_GROUP_LABELS[role.group],
        "slots": list(role.slots),
        "slot_labels": [SLOT_GROUP_LABELS[group] for group in role.slots],
        "side": role.side,
        "requires": role.requires,
        "descriptor": role.descriptor,
        "alias": role.alias,
        "tags": list(role.tags),
        "description": role.description,
    }


def role_catalog_payload() -> dict[str, object]:
    return {
        "positions": [
            {
                "code": position.code,
                "name": position.name,
                "name_zh": position.name_zh,
                "line": position.line,
                "group": position.group,
                "slot_group": position.slot_group,
                "slot_group_label": (
                    SLOT_GROUP_LABELS[position.slot_group]
                    if position.slot_group
                    else None
                ),
                "in_formation": position.in_formation,
                "description": position.description,
            }
            for position in POSITIONS
        ],
        "slot_groups": [
            {"id": group, "label": label} for group, label in SLOT_GROUPS
        ],
        "roles": [_role_payload(role) for role in ROLES],
        "formations": [_formation_payload(formation) for formation in FORMATIONS],
        "meta": {
            "position_count": len(POSITIONS),
            "formation_position_count": sum(
                1 for position in POSITIONS if position.in_formation
            ),
            "legacy_positions": [
                position.code for position in POSITIONS if not position.in_formation
            ],
            "ip_role_count": len(IN_POSSESSION_ROLES),
            "oop_role_count": len(OUT_OF_POSSESSION_ROLES),
            "role_count": len(ROLES),
            "fm26_formation_count": len(FM26_PRESET_FORMATIONS),
            "classic_formation_count": len(CLASSIC_FORMATIONS),
            "formation_count": len(FORMATIONS),
            "model": "FM26/27 two-phase roles (In Possession / Out of Possession)",
            "role_source": (
                "FM26/FM27 职责名称与可担任位置依据公开职责资料整理；"
                "中文说明与契合评分为 PitchLens 编辑内容，不是 Sports Interactive 官方数据。"
            ),
            "scoring_note": (
                "位置契合优先使用存档位置熟练度（1–20），缺失时退回 PitchLens 编辑位置评分；"
                "职责契合为 PitchLens 编辑属性权重评分，均非 FM 官方评分。"
            ),
            "duties_note": "FM26/FM27 已取消防守/策应/进攻职责，改为有球职责与无球职责双选。",
        },
    }


__all__ = [
    "CLASSIC_FORMATIONS",
    "DEFAULT_ROLE_KEYS",
    "FM26_PRESET_FORMATIONS",
    "FORMATIONS",
    "FORMATION_BY_ID",
    "IN_POSSESSION_ROLES",
    "OUT_OF_POSSESSION_ROLES",
    "PHASE_IP",
    "PHASE_OOP",
    "POSITIONS",
    "ROLES",
    "ROLE_BY_KEY",
    "SLOT_GROUP_LABELS",
    "SLOT_GROUPS",
    "FormationDef",
    "FormationSlotDef",
    "PositionDef",
    "RoleDef",
    "allowed_roles_for_formation",
    "role_allowed_for_slot",
    "role_catalog_payload",
]
