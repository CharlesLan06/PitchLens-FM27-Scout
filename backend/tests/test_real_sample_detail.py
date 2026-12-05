"""Integration coverage for the real import shape: grouped attrs, flat detail."""

from __future__ import annotations

from pathlib import Path

from sqlalchemy import select

from pitchlens_backend.database.models import SavePlayerSnapshot
from pitchlens_backend.parser.fmsave_adapter import FmSaveAdapter
from pitchlens_backend.rpc.context import ApplicationContext
from pitchlens_backend.rpc.handlers.player import player_get
from pitchlens_backend.schemas.player import ATTRIBUTE_NAMES
from pitchlens_backend.schemas.rpc import PlayerGetParams
from pitchlens_backend.services.import_service import ImportConfig, ImportService


class _CappedAdapter:
    """Real save with a bounded player section so the test stays fast."""

    def __init__(self, inner: FmSaveAdapter, limit: int = 100) -> None:
        self._inner = inner
        self._limit = limit

    def __getattr__(self, name: str):
        return getattr(self._inner, name)

    def iter_players(self):
        for index, row in enumerate(self._inner.iter_players()):
            if index >= self._limit:
                break
            yield row


def test_real_sample_player_get_returns_52_flat_attributes(real_save, tmp_path: Path) -> None:
    app = ApplicationContext.create(tmp_path / "real-sample.db")
    try:
        service = ImportService(
            app.session_factory,
            config=ImportConfig(chunk_size=500),
            adapter_factory=lambda path: _CappedAdapter(FmSaveAdapter.open(path)),
        )
        schema = service.import_save(real_save)
        assert schema.counts.players == 100

        with app.session_factory() as session:
            uids = list(
                session.scalars(
                    select(SavePlayerSnapshot.player_uid)
                    .where(SavePlayerSnapshot.save_import_id == schema.id)
                    .limit(10)
                )
            )

        found_non_null = False
        for uid in uids:
            detail = player_get(
                app, PlayerGetParams(import_id=schema.id, player_uid=uid)
            )
            assert set(detail["attributes"]) == set(ATTRIBUTE_NAMES)
            assert all(
                field["status"] == "verified"
                for field in detail["attributes"].values()
            )
            if all(field["value"] is not None for field in detail["attributes"].values()):
                found_non_null = True
                break
        assert found_non_null, "expected at least one sampled player with 52 values"
    finally:
        app.close()
