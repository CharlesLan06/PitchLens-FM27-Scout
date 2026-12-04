"""JSON-RPC over stdio server (Task 2B.1).

The server owns the process boundary:

* stdout carries protocol messages only (one JSON object per line);
* stderr carries every log line;
* requests run on a small thread pool so a long import can be cancelled or
  watched through progress notifications while other requests are answered;
* cancellation is cooperative - a handler must observe ``cancel_check`` (the
  import service does so at every phase and chunk).
"""

from __future__ import annotations

import concurrent.futures as futures
import logging
import sys
import threading
from collections.abc import Callable
from pathlib import Path
from typing import Any, TextIO

from pydantic import ValidationError
from sqlalchemy.exc import SQLAlchemyError

from ..parser.errors import (
    ImportCancelledError,
    ImportFailedError,
    PitchLensError,
    SaveNotFoundError,
    UnsupportedSaveVersionError,
    VersionDetectionError,
)
from ..repositories.errors import ConflictError, RecordNotFoundError
from ..schemas.rpc import RpcErrorCode
from . import handlers
from .context import ApplicationContext
from .protocol import (
    ProtocolError,
    RpcRequest,
    encode,
    error_response,
    is_notification,
    parse_line,
    parse_request,
    progress_notification,
    success_response,
)

LOG = logging.getLogger("pitchlens.rpc")

ProgressFn = Callable[[str, int], None]


def _validation_message(exc: ValidationError) -> str:
    parts: list[str] = []
    for error in exc.errors()[:5]:
        location = ".".join(str(part) for part in error.get("loc", ())) or "params"
        parts.append(f"{location}: {error.get('msg', 'invalid value')}")
    return "invalid params: " + "; ".join(parts)


def _error_code(exc: BaseException) -> tuple[str, str]:
    """Map an exception to ``(code, message)`` for the wire."""
    if isinstance(exc, RecordNotFoundError):
        return RpcErrorCode.NOT_FOUND, str(exc)
    if isinstance(exc, SaveNotFoundError):
        return RpcErrorCode.NOT_FOUND, str(exc)
    if isinstance(exc, ConflictError):
        return RpcErrorCode.CONFLICT, str(exc)
    if isinstance(exc, ImportCancelledError):
        return RpcErrorCode.CANCELLED, str(exc)
    if isinstance(exc, UnsupportedSaveVersionError):
        return RpcErrorCode.UNSUPPORTED_VERSION, str(exc)
    if isinstance(exc, ImportFailedError):
        return RpcErrorCode.IMPORT_FAILED, str(exc)
    if isinstance(exc, VersionDetectionError):
        return RpcErrorCode.IMPORT_FAILED, str(exc)
    if isinstance(exc, (ValueError, TypeError)):
        return RpcErrorCode.INVALID_PARAMS, str(exc)
    if isinstance(exc, SQLAlchemyError):
        return RpcErrorCode.DATABASE_ERROR, str(exc)
    if isinstance(exc, OSError):
        return RpcErrorCode.EXPORT_FAILED, str(exc)
    if isinstance(exc, PitchLensError):
        return RpcErrorCode.INTERNAL_ERROR, str(exc)
    return RpcErrorCode.INTERNAL_ERROR, str(exc)


class RpcServer:
    """NDJSON JSON-RPC loop over a pair of text streams."""

    def __init__(
        self,
        app: ApplicationContext,
        *,
        stdin: TextIO,
        stdout: TextIO,
        max_workers: int = 4,
    ) -> None:
        if max_workers < 1:
            raise ValueError("max_workers must be at least 1")
        self._app = app
        self._stdin = stdin
        self._stdout = stdout
        self._write_lock = threading.Lock()
        self._executor = futures.ThreadPoolExecutor(
            max_workers=max_workers, thread_name_prefix="pitchlens-rpc"
        )
        self._cancel_lock = threading.Lock()
        self._cancellations: dict[str, threading.Event] = {}
        self._stopping = False

    # -- lifecycle ---------------------------------------------------------

    def serve_forever(self) -> int:
        LOG.info("rpc server ready db=%s", self._app.db_path)
        try:
            for line in self._stdin:
                stripped = line.strip()
                if not stripped:
                    continue
                self._handle_line(stripped)
                if self._stopping:
                    break
        except KeyboardInterrupt:  # pragma: no cover - interactive use
            LOG.info("interrupted")
        finally:
            self.shutdown()
        LOG.info("rpc server stopped")
        return 0

    def shutdown(self) -> None:
        self._stopping = True
        self._executor.shutdown(wait=True)

    # -- framing -----------------------------------------------------------

    def _handle_line(self, line: str) -> None:
        try:
            payload = parse_line(line)
        except ProtocolError as exc:
            self._send(error_response(None, exc.code, exc.message))
            return

        if is_notification(payload):
            self._handle_notification(payload)
            return

        request_id = payload.get("id")
        safe_id = request_id if isinstance(request_id, (str, int)) else None
        try:
            request = parse_request(payload)
        except ProtocolError as exc:
            self._send(error_response(safe_id, exc.code, exc.message))
            return

        entry = handlers.get_method(request.method)
        if entry is None:
            self._send(
                error_response(
                    request.id,
                    RpcErrorCode.METHOD_NOT_FOUND,
                    f"unknown method: {request.method}",
                )
            )
            return

        params_model, handler = entry
        event = threading.Event()
        key = str(request.id)
        with self._cancel_lock:
            self._cancellations[key] = event
        self._executor.submit(self._run, request, params_model, handler, event)

    def _handle_notification(self, payload: dict[str, Any]) -> None:
        method = payload.get("method")
        if method != "cancel":
            LOG.warning("ignoring unknown notification: %r", method)
            return
        params = payload.get("params") or {}
        request_id = params.get("request_id") if isinstance(params, dict) else None
        with self._cancel_lock:
            event = self._cancellations.get(str(request_id))
        if event is None:
            LOG.warning("cancel for unknown request: %r", request_id)
            return
        event.set()
        LOG.info("cancel requested for request %r", request_id)

    def _send(self, message: dict[str, Any]) -> None:
        line = encode(message) + "\n"
        with self._write_lock:
            self._stdout.write(line)
            self._stdout.flush()

    # -- request execution -------------------------------------------------

    def _run(
        self,
        request: RpcRequest,
        params_model: type,
        handler: Callable[..., dict[str, Any]],
        event: threading.Event,
    ) -> None:
        key = str(request.id)

        def progress(stage: str, percent: int) -> None:
            if event.is_set():
                return
            self._send(progress_notification(request.id, stage, percent))

        try:
            try:
                params = params_model.model_validate(request.params or {})
            except ValidationError as exc:
                self._send(
                    error_response(
                        request.id,
                        RpcErrorCode.INVALID_PARAMS,
                        _validation_message(exc),
                    )
                )
                return

            try:
                data = handler(
                    self._app,
                    params,
                    progress=progress,
                    cancel_check=event.is_set,
                )
            except ImportCancelledError as exc:
                self._send(
                    error_response(request.id, RpcErrorCode.CANCELLED, str(exc))
                )
                return
            except ValidationError as exc:
                LOG.exception("handler returned invalid data for %s", request.method)
                self._send(
                    error_response(
                        request.id, RpcErrorCode.INTERNAL_ERROR, _validation_message(exc)
                    )
                )
                return
            except Exception as exc:  # noqa: BLE001 - wire boundary
                code, message = _error_code(exc)
                if code == RpcErrorCode.INTERNAL_ERROR:
                    LOG.exception("request %r (%s) failed", request.id, request.method)
                else:
                    LOG.info(
                        "request %r (%s) failed: %s: %s",
                        request.id,
                        request.method,
                        type(exc).__name__,
                        exc,
                    )
                self._send(error_response(request.id, code, message))
                return

            self._send(success_response(request.id, data))
        finally:
            with self._cancel_lock:
                self._cancellations.pop(key, None)


def configure_logging(stream: TextIO | None = None) -> None:
    """Send backend logs to stderr (stdout is reserved for the protocol)."""
    target = stream if stream is not None else sys.stderr
    root = logging.getLogger()
    if not root.handlers:
        handler = logging.StreamHandler(target)
        handler.setFormatter(
            logging.Formatter(
                "%(asctime)s %(levelname)s %(name)s: %(message)s",
                datefmt="%Y-%m-%dT%H:%M:%S",
            )
        )
        root.addHandler(handler)
    root.setLevel(logging.INFO)


def serve(
    *,
    db_path: str | Path,
    export_dir: str | Path | None = None,
    stdin: TextIO | None = None,
    stdout: TextIO | None = None,
    max_workers: int = 4,
) -> int:
    """Run the stdio RPC server until stdin closes."""
    configure_logging()
    app = ApplicationContext.create(db_path, export_dir=export_dir)
    source_stdin = stdin if stdin is not None else sys.stdin
    protocol_stdout: TextIO
    redirect_stdout = stdout is None
    if stdout is None:
        protocol_stdout = sys.stdout
        try:
            protocol_stdout.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):  # pragma: no cover - legacy streams
            pass
        # From here on a stray ``print`` goes to stderr, never into the protocol.
        sys.stdout = sys.stderr
    else:
        protocol_stdout = stdout

    try:
        server = RpcServer(
            app,
            stdin=source_stdin,
            stdout=protocol_stdout,
            max_workers=max_workers,
        )
        return server.serve_forever()
    finally:
        app.close()
        if redirect_stdout:  # pragma: no cover - process teardown
            sys.stdout = sys.__stdout__


__all__ = ["RpcServer", "configure_logging", "serve"]
