"""ordered, case-insensitive player listing index

Revision ID: 9c1f2a7b4d10
Revises: fd106a8d56a1
Create Date: 2026-12-04 23:50:00.000000

Adds a covering ordering index for the default ``player.search`` sort
(``name COLLATE NOCASE, player_uid`` scoped to one import).  The plain-column
form cannot express the collation, so the DDL is issued verbatim; SQLite
supports expression indexes here.
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = "9c1f2a7b4d10"
down_revision: Union[str, None] = "fd106a8d56a1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_INDEX = "ix_save_player_snapshots_import_name"


def upgrade() -> None:
    op.execute(
        f"CREATE INDEX {_INDEX} ON save_player_snapshots "
        "(save_import_id, name COLLATE NOCASE, player_uid)"
    )


def downgrade() -> None:
    op.execute(f"DROP INDEX IF EXISTS {_INDEX}")
