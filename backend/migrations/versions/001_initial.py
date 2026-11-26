"""Initial relational schema and pgvector extension."""
from alembic import op
import sqlalchemy as sa
from pgvector.sqlalchemy import Vector
revision = '001'
down_revision = None

def upgrade():
    op.execute('CREATE EXTENSION IF NOT EXISTS vector')
    op.create_table('users', sa.Column('id', sa.String(36), primary_key=True), sa.Column('email', sa.String(254), nullable=False, unique=True), sa.Column('password', sa.Text(), nullable=False), sa.Column('role', sa.String(20), nullable=False))
    op.create_table('sessions', sa.Column('token_hash', sa.String(64), primary_key=True), sa.Column('user_id', sa.String(36), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False), sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False))
    op.create_table('settings', sa.Column('id', sa.Integer(), primary_key=True), sa.Column('value', sa.JSON(), nullable=False))
    op.create_table('templates', sa.Column('id', sa.String(36), primary_key=True), sa.Column('name', sa.String(160), nullable=False), sa.Column('prompt', sa.Text(), nullable=False))
    op.create_table('meetings',
        sa.Column('id', sa.String(36), primary_key=True), sa.Column('owner_id', sa.String(36), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('title', sa.String(240), nullable=False), sa.Column('created_at', sa.DateTime(timezone=True), nullable=False), sa.Column('consent_at', sa.DateTime(timezone=True), nullable=False), sa.Column('consent_text', sa.Text(), nullable=False), sa.Column('filename', sa.String(260), nullable=False),
        sa.Column('status', sa.String(30), nullable=False), sa.Column('progress', sa.Integer(), nullable=False), sa.Column('error', sa.Text()), sa.Column('duration', sa.Float(), nullable=False), sa.Column('language', sa.String(30)), sa.Column('summary', sa.JSON(), nullable=False), sa.Column('speakers', sa.JSON(), nullable=False), sa.Column('processing_config', sa.JSON(), nullable=False), sa.Column('template_prompt', sa.Text(), nullable=False), sa.Column('attempts', sa.Integer(), nullable=False), sa.Column('lease_until', sa.DateTime(timezone=True)), sa.Column('deleted', sa.Boolean(), nullable=False), sa.Column('revision', sa.Integer(), nullable=False), sa.Column('summary_stale', sa.Boolean(), nullable=False))
    op.create_index('ix_meetings_owner_id', 'meetings', ['owner_id'])
    op.create_index('ix_meetings_status', 'meetings', ['status'])
    op.create_table('segments', sa.Column('id', sa.String(36), primary_key=True), sa.Column('meeting_id', sa.String(36), sa.ForeignKey('meetings.id', ondelete='CASCADE'), nullable=False), sa.Column('ordinal', sa.Integer(), nullable=False), sa.Column('start', sa.Float(), nullable=False), sa.Column('end', sa.Float(), nullable=False), sa.Column('text', sa.Text(), nullable=False), sa.Column('speaker', sa.String(80), nullable=False), sa.Column('embedding', Vector()), sa.Column('embedding_model', sa.String(120)))
    op.create_index('ix_segments_meeting_id', 'segments', ['meeting_id'])
    op.create_table('actions', sa.Column('id', sa.String(36), primary_key=True), sa.Column('meeting_id', sa.String(36), sa.ForeignKey('meetings.id', ondelete='CASCADE'), nullable=False), sa.Column('text', sa.Text(), nullable=False), sa.Column('owner', sa.String(240), nullable=False), sa.Column('deadline', sa.String(240), nullable=False), sa.Column('segment_id', sa.String(36), sa.ForeignKey('segments.id', ondelete='CASCADE'), nullable=False), sa.Column('quote', sa.Text(), nullable=False), sa.Column('completed', sa.Boolean(), nullable=False))
    op.create_index('ix_actions_meeting_id', 'actions', ['meeting_id'])

def downgrade():
    for name in ('actions', 'segments', 'meetings', 'templates', 'settings', 'sessions', 'users'):
        op.drop_table(name)
