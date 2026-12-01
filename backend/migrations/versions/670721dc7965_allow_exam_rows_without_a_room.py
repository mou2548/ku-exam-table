"""allow exam rows without a room

Revision ID: 670721dc7965
Revises: 3f0a43b56cbf
"""

import sqlalchemy as sa
from alembic import op

revision = "670721dc7965"
down_revision = "3f0a43b56cbf"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("exam_rows") as table:
        table.alter_column("room", existing_type=sa.Text(), nullable=True)
        table.alter_column("building", existing_type=sa.Text(), nullable=True)


def downgrade():
    with op.batch_alter_table("exam_rows") as table:
        table.alter_column("room", existing_type=sa.Text(), nullable=False)
        table.alter_column("building", existing_type=sa.Text(), nullable=False)
