"""Performance acceptance against the full imported dataset (opt-in)."""

from __future__ import annotations

from pathlib import Path

import pytest

from pitchlens_backend.repositories.errors import RecordNotFoundError
from pitchlens_backend.rpc.context import ApplicationContext
from rpc_support import dispatch

pytestmark = pytest.mark.perf

REAL_DB = Path(__file__).resolve().parents[1] / "var" / "real.db"


@pytest.fixture(scope="module")
def real_app():
    if not REAL_DB.is_file():
        pytest.skip(f"full dataset not imported: {REAL_DB}")
    app = ApplicationContext.create(REAL_DB, migrate=False)
    try:
        latest = app.saves.latest_ready()
    except RecordNotFoundError:
        app.close()
        pytest.skip("real database has no ready import")
    if latest.counts.players < 1000:
        app.close()
        pytest.skip("real database import is too small for acceptance")
    # Warm SQLite/OS page cache so the latency gates measure query cost rather
    # than first-touch disk reads after a reboot. The benchmark numbers in
    # docs/benchmark.md are also warm-cache measurements.
    dispatch(app, "player.search", {"page": 1, "page_size": 200})
    yield app
    app.close()


def test_search_single_page_under_300ms(real_app) -> None:
    result = dispatch(real_app, "player.search", {"page": 1, "page_size": 50})
    assert result["total"] > 1000
    assert len(result["items"]) == 50
    assert result["elapsed_ms"] <= 300, result["elapsed_ms"]


def test_search_latest_page_under_300ms(real_app) -> None:
    first = dispatch(real_app, "player.search", {"page": 1, "page_size": 200})
    assert first["elapsed_ms"] <= 300
    last_page = dispatch(
        real_app, "player.search", {"page": first["page_count"], "page_size": 200}
    )
    assert last_page["elapsed_ms"] <= 300


def test_filtered_search_under_300ms(real_app) -> None:
    result = dispatch(
        real_app,
        "player.search",
        {
            "query": "a",
            "age_min": 18,
            "age_max": 23,
            "page_size": 50,
            "sort_by": "ca",
            "sort_dir": "desc",
        },
    )
    assert result["total"] > 0
    assert result["elapsed_ms"] <= 300


def test_compare_six_players_under_1s(real_app) -> None:
    page = dispatch(real_app, "player.search", {"page": 1, "page_size": 6})
    uids = [item["player_uid"] for item in page["items"]]
    assert len(uids) <= 6
    if len(uids) < 2:
        pytest.skip("not enough players")
    result = dispatch(real_app, "player.compare", {"player_uids": uids[:6]})
    assert result["elapsed_ms"] <= 1000, result["elapsed_ms"]
    assert len(result["metrics"]) == 52
    assert len(result["players"]) == len(uids[:6])
