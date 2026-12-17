"""field verification ledger for provenance and cross-build inheritance

Revision ID: d6a2f7c18e4b
Revises: c4e8a1f2d6b0
Create Date: 2026-12-17 20:23:00.000000
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.orm import Session

revision: str = "d6a2f7c18e4b"
down_revision: Union[str, None] = "c4e8a1f2d6b0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_VERIFICATION_STATES = (
    "'verified', 'unconfirmed', 'missing', 'not_applicable'"
)
_VERIFICATION_SOURCES = (
    "'fmsave_verified', 'manual_spotcheck', 'inherited_build', 'user_override'"
)


def upgrade() -> None:
    op.create_table(
        "field_verifications",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("save_import_id", sa.String(length=36), nullable=True),
        sa.Column("game", sa.String(length=16), nullable=False),
        sa.Column("build", sa.String(length=64), nullable=False),
        sa.Column("build_number", sa.Integer(), nullable=False),
        sa.Column("field_key", sa.String(length=160), nullable=False),
        sa.Column("verification_state", sa.String(length=24), nullable=False),
        sa.Column("verification_source", sa.String(length=24), nullable=True),
        sa.Column("evidence_ref", sa.String(length=512), nullable=True),
        sa.Column("inherited_from_build", sa.String(length=64), nullable=True),
        sa.Column("field_signature", sa.String(length=64), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            f"verification_state IN ({_VERIFICATION_STATES})",
            name="verification_state_valid",
        ),
        sa.CheckConstraint(
            f"verification_source IS NULL OR verification_source IN ({_VERIFICATION_SOURCES})",
            name="verification_source_valid",
        ),
        sa.ForeignKeyConstraint(
            ["save_import_id"], ["save_imports.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_field_verifications_import_state",
        "field_verifications",
        ["save_import_id", "verification_state"],
        unique=False,
    )
    op.create_index(
        "uq_field_verifications_anchor",
        "field_verifications",
        ["game", "build", "field_key"],
        unique=True,
        sqlite_where=sa.text("save_import_id IS NULL"),
    )
    op.create_index(
        "uq_field_verifications_import_field",
        "field_verifications",
        ["save_import_id", "field_key"],
        unique=True,
        sqlite_where=sa.text("save_import_id IS NOT NULL"),
    )
    # Data migration: seed the build anchors that already hold manual /
    # fmsave_verified evidence and attach provenance to existing ready imports.
    # Only rows whose four-state status changes (27.2.0 user overrides) have
    # their field_quality status/note touched; 27.1.1 manual evidence stays.
    from pitchlens_backend.services.field_verification import backfill_existing_imports

    with Session(bind=op.get_bind()) as session:
        backfill_existing_imports(session)
        session.commit()


def downgrade() -> None:
    op.drop_index("uq_field_verifications_import_field", table_name="field_verifications")
    op.drop_index("uq_field_verifications_anchor", table_name="field_verifications")
    op.drop_index(
        "ix_field_verifications_import_state", table_name="field_verifications"
    )
    op.drop_table("field_verifications")
