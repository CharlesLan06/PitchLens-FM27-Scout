"""Version detection must never silently promote an unregistered build."""

from __future__ import annotations

from pitchlens_backend.schemas.enums import SupportTier
from pitchlens_backend.parser.version_detector import VersionInfo, detect_file_version


def test_known_fm26_fixture_is_supported(synthetic_save):
    info = detect_file_version(synthetic_save)
    assert info.game == "FM26"
    assert info.build == "26.3.2+2329565"
    assert info.known_build is True
    assert info.support_tier is SupportTier.SUPPORTED
    assert info.is_supported is True
    assert info.is_experimental is False
    assert info.game_date.isoformat() == "2031-03-01"


def test_metadata_only_fixture_is_readable(metadata_only_save):
    info = detect_file_version(metadata_only_save)
    assert info.game == "FM27"
    assert info.build == "27.0.0+2486695"
    assert info.known_build is True


def test_unknown_fm27_build_is_experimental():
    info = VersionInfo(
        game="FM27",
        build="27.1.1+2511875",
        build_number=2_511_875,
        known_build=False,
        db_version="27.0.0+0",
        game_date=None,
        save_name="test",
        sections=80,
        support_tier=SupportTier.EXPERIMENTAL,
        unverified_fields=(),
    )
    assert info.is_experimental is True
    assert info.is_supported is False


def test_unknown_other_game_build_is_unsupported():
    info = VersionInfo(
        game="FM99",
        build="99.0.0+1",
        build_number=1,
        known_build=False,
        db_version=None,
        game_date=None,
        save_name="test",
        sections=1,
        support_tier=SupportTier.UNSUPPORTED,
        unverified_fields=(),
    )
    assert info.is_supported is False
    assert info.is_experimental is False
