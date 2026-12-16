"""nullable contract end date on save snapshots

Revision ID: c4e8a1f2d6b0
Revises: b7d2e5f9c1a4
Create Date: 2026-12-16 20:15:00.000000
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c4e8a1f2d6b0"
down_revision: Union[str, None] = "b7d2e5f9c1a4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("save_player_snapshots") as batch:
        batch.add_column(sa.Column("contract_end_date", sa.Date(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("save_player_snapshots") as batch:
        batch.drop_column("contract_end_date")
