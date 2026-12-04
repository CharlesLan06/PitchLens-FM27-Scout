"""Shortlist RPC handlers."""

from __future__ import annotations

from ...schemas.rpc import (
    ShortlistAddMemberParams,
    ShortlistCreateParams,
    ShortlistDeleteParams,
    ShortlistGetParams,
    ShortlistListParams,
    ShortlistRemoveMemberParams,
    ShortlistView,
)
from ...services.import_service import CancelCheck, ProgressCallback
from ..context import ApplicationContext
from . import method


@method("shortlist.create", ShortlistCreateParams)
def shortlist_create(
    app: ApplicationContext,
    params: ShortlistCreateParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    view = app.shortlists.create(params.name, params.description)
    return ShortlistView.model_validate(view).model_dump(mode="json")


@method("shortlist.list", ShortlistListParams)
def shortlist_list(
    app: ApplicationContext,
    params: ShortlistListParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    views = app.shortlists.list(include_members=params.include_members)
    return {
        "shortlists": [
            ShortlistView.model_validate(view).model_dump(mode="json")
            for view in views
        ],
        "count": len(views),
    }


@method("shortlist.get", ShortlistGetParams)
def shortlist_get(
    app: ApplicationContext,
    params: ShortlistGetParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    view = app.shortlists.get(
        params.shortlist_id, include_members=params.include_members
    )
    return ShortlistView.model_validate(view).model_dump(mode="json")


@method("shortlist.add_member", ShortlistAddMemberParams)
def shortlist_add_member(
    app: ApplicationContext,
    params: ShortlistAddMemberParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    return app.shortlists.add_member(
        params.shortlist_id, params.player_uid, params.note
    )


@method("shortlist.remove_member", ShortlistRemoveMemberParams)
def shortlist_remove_member(
    app: ApplicationContext,
    params: ShortlistRemoveMemberParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    return app.shortlists.remove_member(params.shortlist_id, params.player_uid)


@method("shortlist.delete", ShortlistDeleteParams)
def shortlist_delete(
    app: ApplicationContext,
    params: ShortlistDeleteParams,
    *,
    progress: ProgressCallback | None = None,
    cancel_check: CancelCheck | None = None,
) -> dict:
    return app.shortlists.delete(params.shortlist_id)
