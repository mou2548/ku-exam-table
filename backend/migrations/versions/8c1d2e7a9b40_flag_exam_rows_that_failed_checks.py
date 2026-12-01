"""flag exam rows that failed checks

Revision ID: 8c1d2e7a9b40
Revises: 670721dc7965
"""

import sqlalchemy as sa
from alembic import op

revision = "8c1d2e7a9b40"
down_revision = "670721dc7965"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("exam_rows", sa.Column("problem", sa.Text(), nullable=True))


def downgrade():
    with op.batch_alter_table("exam_rows") as table:
        table.drop_column("problem")
