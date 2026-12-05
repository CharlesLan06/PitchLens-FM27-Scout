"""comparison preset context: role profile and source import

Revision ID: b7d2e5f9c1a4
Revises: 9c1f2a7b4d10
Create Date: 2026-12-05 19:20:00.000000

Task 3B.3 requires a saved comparison preset to capture the optional role
profile and the save import it was built from, so a restored preset keeps the
exact scoring context.  Both columns are nullable: presets written before this
revision stay valid.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b7d2e5f9c1a4"
down_revision: Union[str, None] = "9c1f2a7b4d10"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("comparison_presets") as batch:
        batch.add_column(sa.Column("role_profile", sa.String(length=64), nullable=True))
        batch.add_column(sa.Column("save_import_id", sa.String(length=36), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("comparison_presets") as batch:
        batch.drop_column("save_import_id")
        batch.drop_column("role_profile")
