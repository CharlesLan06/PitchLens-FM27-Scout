"""Shared repository plumbing.

Every write goes through :meth:`Repository.write`, which serialises writers with
the application-wide write lock and wraps the statements in one transaction.
SQLite allows a single writer, so this is also what keeps a shortlist edit from
failing while a long import is committing.
"""

from __future__ import annotations

import threading
from collections.abc import Callable, Iterator
from contextlib import contextmanager

from sqlalchemy.orm import Session

SessionFactory = Callable[[], Session]


class Repository:
    def __init__(
        self,
        session_factory: SessionFactory,
        write_lock: threading.RLock | None = None,
    ) -> None:
        self._session_factory = session_factory
        self._write_lock = write_lock or threading.RLock()

    @contextmanager
    def read(self) -> Iterator[Session]:
        with self._session_factory() as session:
            yield session

    @contextmanager
    def write(self) -> Iterator[Session]:
        with self._write_lock:
            with self._session_factory() as session:
                with session.begin():
                    yield session
