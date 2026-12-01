"""create documents and exam rows

Revision ID: 3f0a43b56cbf
Revises:
"""

import sqlalchemy as sa
from alembic import op

revision = "3f0a43b56cbf"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "documents",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("url", sa.Text(), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column("publisher", sa.String(length=16), nullable=False),
        sa.Column("campus", sa.String(length=32), nullable=False),
        sa.Column("term", sa.String(length=8), nullable=False),
        sa.Column("exam_type", sa.String(length=16), nullable=False),
        sa.Column("version_label", sa.String(length=64), nullable=True),
        sa.Column("is_draft", sa.Boolean(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column(
            "fetched_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("exam_type IN ('midterm', 'final')", name="exam_type_known"),
        sa.CheckConstraint("status IN ('quarantined', 'published')", name="status_known"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("sha256"),
    )
    op.create_table(
        "exam_rows",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("document_id", sa.Integer(), nullable=False),
        sa.Column("course_id", sa.String(length=8), nullable=False),
        sa.Column("course_suffix", sa.String(length=4), nullable=True),
        sa.Column("sections", sa.JSON(), nullable=False),
        sa.Column("id_years", sa.JSON(), nullable=False),
        sa.Column("id_from", sa.String(length=16), nullable=True),
        sa.Column("id_to", sa.String(length=16), nullable=True),
        sa.Column("exam_date", sa.Date(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("room", sa.Text(), nullable=False),
        sa.Column("building", sa.Text(), nullable=False),
        sa.Column("part", sa.String(length=8), nullable=True),
        sa.Column("dept_run", sa.Boolean(), nullable=False),
        sa.Column("online_in_room", sa.Boolean(), nullable=False),
        sa.Column("contact_instructor", sa.Boolean(), nullable=False),
        sa.Column("page", sa.Integer(), nullable=False),
        sa.CheckConstraint("length(course_id) = 8", name="course_id_has_8_digits"),
        sa.ForeignKeyConstraint(["document_id"], ["documents.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_exam_rows_course_id", "exam_rows", ["course_id"], unique=False)


def downgrade():
    op.drop_index("ix_exam_rows_course_id", table_name="exam_rows")
    op.drop_table("exam_rows")
    op.drop_table("documents")
