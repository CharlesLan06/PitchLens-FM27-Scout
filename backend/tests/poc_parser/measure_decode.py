"""Isolate fmsave decode cost from POC export/analysis overhead (research utility).

Opens a save copy read-only, reads clubs/players/contracts, and reports timings plus
tracemalloc peak. Writes nothing except an optional JSON summary. Usage:

    python measure_decode.py "<save copy.fm>" --out results/real/decode_only.json
"""

from __future__ import annotations

import argparse
import json
import time
import tracemalloc
from pathlib import Path

import fmsave


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("save", type=Path)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()

    try:
        import psutil

        rss_start = psutil.Process().memory_info().rss / 1024 / 1024
    except Exception:  # noqa: BLE001
        rss_start = None

    tracemalloc.start()
    started = time.perf_counter()
    save = fmsave.open(args.save)
    opened = time.perf_counter()
    info = save.info
    clubs = save.clubs()
    after_clubs = time.perf_counter()
    players = save.players()
    after_players = time.perf_counter()
    contracts = save.contracts()
    after_contracts = time.perf_counter()
    save.close()
    current, peak = tracemalloc.get_traced_memory()

    try:
        import psutil

        rss_end = psutil.Process().memory_info().rss / 1024 / 1024
    except Exception:  # noqa: BLE001
        rss_end = None

    result = {
        "save": str(args.save),
        "game": info.game,
        "build": info.build,
        "known_build": info.known_build,
        "counts": {"clubs": len(clubs), "players": len(players), "contracts": len(contracts)},
        "timings_ms": {
            "open": round((opened - started) * 1000, 2),
            "clubs": round((after_clubs - opened) * 1000, 2),
            "players": round((after_players - after_clubs) * 1000, 2),
            "contracts": round((after_contracts - after_players) * 1000, 2),
            "decode_total": round((after_contracts - started) * 1000, 2),
        },
        "tracemalloc_peak_mb": round(peak / 1024 / 1024, 3),
        "tracemalloc_current_mb": round(current / 1024 / 1024, 3),
        "rss_start_mb": None if rss_start is None else round(rss_start, 2),
        "rss_end_mb": None if rss_end is None else round(rss_end, 2),
    }
    text = json.dumps(result, ensure_ascii=False, indent=2)
    print(text)
    if args.out is not None:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
