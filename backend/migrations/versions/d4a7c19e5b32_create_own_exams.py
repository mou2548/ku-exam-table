"""create own exams

Revision ID: d4a7c19e5b32
Revises: 8c1d2e7a9b40
"""

import sqlalchemy as sa
from alembic import op

revision = "d4a7c19e5b32"
down_revision = "8c1d2e7a9b40"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "own_exams",
        sa.Column("owner", sa.String(length=64), nullable=False),
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("term", sa.String(length=8), nullable=False),
        sa.Column("exam_type", sa.String(length=16), nullable=False),
        sa.Column("title", sa.String(length=80), nullable=False),
        sa.Column("code", sa.String(length=20), nullable=False),
        sa.Column("exam_date", sa.Date(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("room", sa.String(length=40), nullable=False),
        sa.Column("note", sa.String(length=200), nullable=False),
        sa.Column("course_id", sa.String(length=8), nullable=True),
        sa.Column("course_suffix", sa.String(length=4), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("exam_type IN ('midterm', 'final')", name="own_exam_type_known"),
        sa.PrimaryKeyConstraint("owner", "id"),
    )
    op.create_index("ix_own_exams_owner_term", "own_exams", ["owner", "term"], unique=False)


def downgrade():
    op.drop_index("ix_own_exams_owner_term", table_name="own_exams")
    op.drop_table("own_exams")
