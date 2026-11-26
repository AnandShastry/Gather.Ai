"""Capture source and uploader-reported recording start/duration."""
from alembic import op
import sqlalchemy as sa
revision = '002'
down_revision = '001'

def upgrade():
    op.add_column('meetings', sa.Column('capture_metadata', sa.JSON(), nullable=False, server_default=sa.text("'{}'")))
    op.alter_column('meetings', 'capture_metadata', server_default=None)

def downgrade():
    op.drop_column('meetings', 'capture_metadata')
