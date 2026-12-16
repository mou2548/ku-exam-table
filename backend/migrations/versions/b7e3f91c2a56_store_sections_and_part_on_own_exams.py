"""store sections and part on own exams

Revision ID: b7e3f91c2a56
Revises: d4a7c19e5b32
"""

import sqlalchemy as sa
from alembic import op

revision = "b7e3f91c2a56"
down_revision = "d4a7c19e5b32"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("own_exams") as table:
        table.add_column(
            sa.Column("sections", sa.JSON(), nullable=False, server_default=sa.text("'[]'"))
        )
        table.add_column(sa.Column("part", sa.String(length=4), nullable=True))
        table.create_check_constraint("own_exam_part_known", "part IN ('lect', 'lab')")


def downgrade():
    with op.batch_alter_table("own_exams") as table:
        table.drop_constraint("own_exam_part_known", type_="check")
        table.drop_column("part")
        table.drop_column("sections")
