"""Build the synthetic fixtures used by the documented POC runs.

These are NOT real FM27 saves. They exist so the parser can be exercised end to end on a
machine that has no Football Manager installation:

  fixtures_demo/fm26_synthetic_career.fm  - upstream fmsave FM26 career fixture (4 players,
                                            3 clubs) that exercises the decode path.
  fixtures_demo/fm27_metadata_only.fm     - FM27 container with summary + game_info only;
                                            opens and reports its build, but has no game_db.

Usage: python make_fixtures.py [--out DIR]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synthetic  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parent / "fixtures_demo")
    args = parser.parse_args()

    out: Path = args.out
    out.mkdir(parents=True, exist_ok=True)
    fm26 = synthetic.build_fm26_career(out / "fm26_synthetic_career.fm")
    fm27 = synthetic.build_fm27_metadata(out / "fm27_metadata_only.fm")
    for path in (fm26, fm27):
        print(f"{path}  {path.stat().st_size:,} bytes")
    print("Reminder: synthetic fixtures, not real FM27 saves.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
