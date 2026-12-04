"""Shortlists: create, list, membership CRUD and validation."""

from __future__ import annotations

import pytest

from pitchlens_backend.repositories.errors import ConflictError, RecordNotFoundError
from rpc_support import dispatch


def _create(app, name="Wonderkids") -> dict:
    return dispatch(app, "shortlist.create", {"name": name, "description": "watch"})


def test_create_and_list(rpc_app) -> None:
    created = _create(rpc_app)
    assert created["name"] == "Wonderkids"
    assert created["member_count"] == 0
    assert created["members"] == []

    listing = dispatch(rpc_app, "shortlist.list", {})
    assert listing["count"] == 1
    assert listing["shortlists"][0]["id"] == created["id"]
    assert listing["shortlists"][0]["members"] == []


def test_members_roundtrip(rpc_app) -> None:
    shortlist = _create(rpc_app)
    sid = shortlist["id"]
    member = dispatch(
        rpc_app, "shortlist.add_member", {"shortlist_id": sid, "player_uid": 1001}
    )
    assert member["player_uid"] == 1001
    assert member["name"] == "Aaron Anchor"
    dispatch(rpc_app, "shortlist.add_member", {"shortlist_id": sid, "player_uid": 1003})

    detail = dispatch(rpc_app, "shortlist.get", {"shortlist_id": sid})
    assert detail["member_count"] == 2
    assert [row["player_uid"] for row in detail["members"]] == [1001, 1003]

    listing = dispatch(rpc_app, "shortlist.list", {"include_members": True})
    assert listing["shortlists"][0]["member_count"] == 2

    removed = dispatch(
        rpc_app, "shortlist.remove_member", {"shortlist_id": sid, "player_uid": 1001}
    )
    assert removed["removed"] is True
    detail = dispatch(rpc_app, "shortlist.get", {"shortlist_id": sid})
    assert [row["player_uid"] for row in detail["members"]] == [1003]


def test_duplicate_member_conflicts(rpc_app) -> None:
    sid = _create(rpc_app)["id"]
    dispatch(rpc_app, "shortlist.add_member", {"shortlist_id": sid, "player_uid": 1001})
    with pytest.raises(ConflictError):
        dispatch(rpc_app, "shortlist.add_member", {"shortlist_id": sid, "player_uid": 1001})


def test_unknown_shortlist_or_player(rpc_app) -> None:
    sid = _create(rpc_app)["id"]
    with pytest.raises(RecordNotFoundError):
        dispatch(rpc_app, "shortlist.get", {"shortlist_id": "missing"})
    with pytest.raises(RecordNotFoundError):
        dispatch(rpc_app, "shortlist.add_member", {"shortlist_id": sid, "player_uid": 42})
    with pytest.raises(RecordNotFoundError):
        dispatch(
            rpc_app, "shortlist.remove_member", {"shortlist_id": sid, "player_uid": 42}
        )


def test_delete(rpc_app) -> None:
    sid = _create(rpc_app)["id"]
    deleted = dispatch(rpc_app, "shortlist.delete", {"shortlist_id": sid})
    assert deleted == {"shortlist_id": sid, "deleted": True}
    with pytest.raises(RecordNotFoundError):
        dispatch(rpc_app, "shortlist.get", {"shortlist_id": sid})
    assert dispatch(rpc_app, "shortlist.list", {})["count"] == 0


def test_blank_name_rejected(rpc_app) -> None:
    with pytest.raises(ConflictError):
        _create(rpc_app, name="   ")
