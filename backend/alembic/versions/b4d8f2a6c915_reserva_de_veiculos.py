"""Reserva de veículos (solicitação, retirada e devolução)

PROPOSTA para revisão humana — não foi aplicada em nenhum banco.
Depende da revisão a7c3e91b4d20 (que cria vehicle.weight_class, usado para
definir quais carros podem ser reservados).

Revision ID: b4d8f2a6c915
Revises: a7c3e91b4d20
Create Date: 2026-11-27 10:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b4d8f2a6c915"
down_revision: Union[str, None] = "a7c3e91b4d20"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "vehicle_request",
        sa.Column("requester_id", sa.Uuid(), nullable=False),
        sa.Column("requester_name", sa.String(length=255), nullable=False),
        sa.Column("use_date", sa.Date(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("destination", sa.String(length=255), nullable=False),
        sa.Column("purpose", sa.String(length=100), nullable=False),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("estimated_km", sa.Numeric(precision=10, scale=1), nullable=True),
        sa.Column("km_source", sa.String(length=10), nullable=True),
        sa.Column("route", sa.JSON(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("vehicle_id", sa.Uuid(), nullable=True),
        sa.Column("plate", sa.String(length=20), nullable=True),
        sa.Column("pickup_at", sa.DateTime(), nullable=True),
        sa.Column("km_out", sa.Integer(), nullable=True),
        sa.Column("photos_pickup", sa.JSON(), nullable=True),
        sa.Column("return_at", sa.DateTime(), nullable=True),
        sa.Column("km_in", sa.Integer(), nullable=True),
        sa.Column("photos_return", sa.JSON(), nullable=True),
        sa.Column("legacy_id", sa.String(length=32), nullable=True),
        sa.Column("created_by", sa.String(length=255), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["requester_id"], ["app_user.id"]),
        sa.ForeignKeyConstraint(["vehicle_id"], ["vehicle.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_vehicle_request_legacy_id"), "vehicle_request", ["legacy_id"], unique=True)
    op.create_index(op.f("ix_vehicle_request_requester_id"), "vehicle_request", ["requester_id"], unique=False)
    op.create_index(op.f("ix_vehicle_request_use_date"), "vehicle_request", ["use_date"], unique=False)
    op.create_index(op.f("ix_vehicle_request_status"), "vehicle_request", ["status"], unique=False)
    op.create_index(op.f("ix_vehicle_request_vehicle_id"), "vehicle_request", ["vehicle_id"], unique=False)
    op.create_index(op.f("ix_vehicle_request_plate"), "vehicle_request", ["plate"], unique=False)


def downgrade() -> None:
    # Rollback: remove a tabela e todas as solicitações registradas.
    op.drop_table("vehicle_request")
