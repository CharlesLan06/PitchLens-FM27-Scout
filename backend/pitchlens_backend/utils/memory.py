"""Optional memory measurement used by the benchmark CLI.

The Gate 1 comparison is against fmsave's decode peak measured with
``tracemalloc`` (424.32 MB), so the same mechanism is used here.  A lightweight
RSS sampler runs in a daemon thread to catch allocations outside Python's
tracker (SQLite page cache, extension buffers).  Measurement is opt-in because
tracemalloc slows the import down and would distort the timing baseline.
"""

from __future__ import annotations

import threading
import time
import tracemalloc
from dataclasses import dataclass
from typing import Any

try:  # psutil is a dev/diagnostic dependency, not required at runtime.
    import psutil
except ImportError:  # pragma: no cover - exercised only without psutil
    psutil = None  # type: ignore[assignment]


@dataclass(frozen=True)
class MemoryStats:
    """Peak allocations observed during one measured operation."""

    peak_traced_bytes: int
    peak_rss_bytes: int | None
    start_rss_bytes: int | None
    end_rss_bytes: int | None

    def as_dict(self) -> dict[str, Any]:
        return {
            "peak_traced_bytes": self.peak_traced_bytes,
            "peak_rss_bytes": self.peak_rss_bytes,
            "start_rss_bytes": self.start_rss_bytes,
            "end_rss_bytes": self.end_rss_bytes,
        }


def _rss_bytes() -> int | None:
    if psutil is None:
        return None
    try:
        return int(psutil.Process().memory_info().rss)
    except Exception:  # pragma: no cover - best effort only
        return None


class MemoryProbe:
    """Context manager measuring peak Python allocation and sampled RSS."""

    def __init__(self, *, sample_interval_s: float = 0.05) -> None:
        self._sample_interval_s = sample_interval_s
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._peak_rss: int | None = _rss_bytes()
        self._start_rss = self._peak_rss
        self._already_tracing = tracemalloc.is_tracing()
        self._peak_traced = 0
        self._stats: MemoryStats | None = None

    def __enter__(self) -> "MemoryProbe":
        if not self._already_tracing:
            tracemalloc.start()
        self._thread = threading.Thread(
            target=self._sample, name="pitchlens-memory-probe", daemon=True
        )
        self._thread.start()
        return self

    def _sample(self) -> None:
        while not self._stop.wait(self._sample_interval_s):
            current = _rss_bytes()
            if current is not None:
                self._peak_rss = (
                    current if self._peak_rss is None else max(self._peak_rss, current)
                )

    def stop(self) -> MemoryStats:
        if self._stats is not None:
            return self._stats
        self._stop.set()
        if self._thread is not None:
            self._thread.join(timeout=2.0)
        current_rss = _rss_bytes()
        if current_rss is not None:
            self._peak_rss = (
                current_rss
                if self._peak_rss is None
                else max(self._peak_rss, current_rss)
            )
        if not self._already_tracing:
            _, peak = tracemalloc.get_traced_memory()
            self._peak_traced = int(peak)
            tracemalloc.stop()
        else:  # pragma: no cover - only when the caller already traces
            _, peak = tracemalloc.get_traced_memory()
            self._peak_traced = int(peak)
        self._stats = MemoryStats(
            peak_traced_bytes=self._peak_traced,
            peak_rss_bytes=self._peak_rss,
            start_rss_bytes=self._start_rss,
            end_rss_bytes=current_rss,
        )
        return self._stats

    def __exit__(self, *exc_info: object) -> None:
        self.stop()


def percentile(values: list[float], fraction: float) -> float | None:
    """Small dependency-free percentile helper for later benchmarks."""
    if not values:
        return None
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, round(fraction * (len(ordered) - 1))))
    return ordered[index]


def elapsed_ms(start: float) -> float:
    return round((time.perf_counter() - start) * 1000, 2)
