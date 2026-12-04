"""JSON-RPC over stdio: NDJSON framing and message shapes (Task 2B.1).

Protocol contract
-----------------
* one JSON object per line;
* request   ``{"id": "...", "method": "...", "params": {...}}``;
* success   ``{"id": "...", "success": true, "data": {...}}``;
* failure   ``{"id": "...", "success": false, "error": {"code": ..., "message": ...}}``;
* progress  ``{"method": "progress", "params": {"request_id", "stage", "percent"}}``;
* cancel    ``{"method": "cancel", "params": {"request_id": "..."}}``.

There is deliberately no ``jsonrpc`` member: the envelope above is the frozen
PitchLens contract (see docs/rpc_contract.md).  stdout carries protocol messages
only; every log line goes to stderr.
"""

from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from ..schemas.rpc import RpcErrorCode


class ProtocolError(Exception):
    """A malformed frame or envelope."""

    def __init__(self, message: str, *, code: str = RpcErrorCode.INVALID_REQUEST) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


class RpcRequest(BaseModel):
    """A request envelope.  ``params`` may be omitted entirely."""

    model_config = ConfigDict(extra="allow")

    id: str | int
    method: str = Field(min_length=1)
    params: dict[str, Any] | None = None


def parse_line(line: str) -> dict[str, Any]:
    """Decode one NDJSON line, raising :class:`ProtocolError` when malformed."""
    try:
        payload = json.loads(line)
    except json.JSONDecodeError as exc:
        raise ProtocolError(f"invalid JSON: {exc.msg}", code=RpcErrorCode.INVALID_REQUEST) from exc
    if not isinstance(payload, dict):
        raise ProtocolError("message must be a JSON object")
    return payload


def parse_request(payload: dict[str, Any]) -> RpcRequest:
    if "id" not in payload:
        raise ProtocolError("request is missing 'id'")
    if "method" not in payload:
        raise ProtocolError("request is missing 'method'")
    try:
        return RpcRequest.model_validate(payload)
    except Exception as exc:  # pydantic.ValidationError
        raise ProtocolError(f"invalid request: {exc}") from exc


def is_notification(payload: dict[str, Any]) -> bool:
    return "method" in payload and "id" not in payload


def clamp_percent(value: Any) -> int:
    try:
        number = int(round(float(value)))
    except (TypeError, ValueError):
        return 0
    return max(0, min(100, number))


def success_response(request_id: str | int, data: Any) -> dict[str, Any]:
    return {"id": request_id, "success": True, "data": data}


def error_response(
    request_id: str | int | None,
    code: str,
    message: str,
) -> dict[str, Any]:
    return {
        "id": request_id,
        "success": False,
        "error": {"code": str(code), "message": str(message)},
    }


def progress_notification(
    request_id: str | int, stage: str, percent: Any
) -> dict[str, Any]:
    return {
        "method": "progress",
        "params": {
            "request_id": request_id,
            "stage": str(stage),
            "percent": clamp_percent(percent),
        },
    }


def encode(message: dict[str, Any]) -> str:
    """Serialize one protocol message as a single NDJSON line."""
    return json.dumps(message, ensure_ascii=False, separators=(",", ":"))


__all__ = [
    "ProtocolError",
    "RpcRequest",
    "clamp_percent",
    "encode",
    "error_response",
    "is_notification",
    "parse_line",
    "parse_request",
    "progress_notification",
    "success_response",
]
