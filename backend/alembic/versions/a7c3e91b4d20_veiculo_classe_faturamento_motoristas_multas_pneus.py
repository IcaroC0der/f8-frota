"""Classe leve/pesado, despesas/km no faturamento, motoristas, multas e pneus

PROPOSTA para revisão humana — não foi aplicada em nenhum banco.

Revision ID: a7c3e91b4d20
Revises: dbc189945b56
Create Date: 2026-11-25 14:30:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a7c3e91b4d20"
down_revision: Union[str, None] = "dbc189945b56"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _base44_columns() -> list[sa.Column]:
    """Colunas do Base44Mixin (mesma ordem do autogenerate das migrations anteriores)."""
    return [
        sa.Column("legacy_id", sa.String(length=32), nullable=True),
        sa.Column("created_by", sa.String(length=255), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    ]


def upgrade() -> None:
    # 1) Classificação leve/pesado no veículo
    op.add_column("vehicle", sa.Column("weight_class", sa.String(length=10), nullable=True))
    op.create_index(op.f("ix_vehicle_weight_class"), "vehicle", ["weight_class"], unique=False)

    # 2) Faturamento de viagem: despesas diárias, ajudante e km inicial/final
    op.add_column("billing_record", sa.Column("daily_expenses", sa.Numeric(precision=12, scale=2), nullable=True))
    op.add_column("billing_record", sa.Column("helper_name", sa.String(length=255), nullable=True))
    op.add_column("billing_record", sa.Column("km_inicial", sa.Integer(), nullable=True))
    op.add_column("billing_record", sa.Column("km_final", sa.Integer(), nullable=True))

    # 3) Motoristas
    op.create_table(
        "driver",
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("cnh_number", sa.String(length=30), nullable=True),
        sa.Column("cnh_category", sa.String(length=5), nullable=True),
        sa.Column("cnh_expiry", sa.Date(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("observation", sa.String(), nullable=True),
        *_base44_columns(),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_driver_legacy_id"), "driver", ["legacy_id"], unique=True)
    op.create_index(op.f("ix_driver_name"), "driver", ["name"], unique=False)

    # 4) Multas
    op.create_table(
        "traffic_fine",
        sa.Column("plate", sa.String(length=20), nullable=False),
        sa.Column("vehicle_id", sa.Uuid(), nullable=True),
        sa.Column("driver_id", sa.Uuid(), nullable=True),
        sa.Column("driver_name", sa.String(length=255), nullable=True),
        sa.Column("fine_date", sa.Date(), nullable=False),
        sa.Column("due_date", sa.Date(), nullable=False),
        sa.Column("amount", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=True),
        sa.Column("paid", sa.Boolean(), nullable=False),
        sa.Column("payment_date", sa.Date(), nullable=True),
        sa.Column("attachment_url", sa.String(length=500), nullable=True),
        sa.Column("observation", sa.String(), nullable=True),
        *_base44_columns(),
        sa.ForeignKeyConstraint(["vehicle_id"], ["vehicle.id"]),
        sa.ForeignKeyConstraint(["driver_id"], ["driver.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_traffic_fine_legacy_id"), "traffic_fine", ["legacy_id"], unique=True)
    op.create_index(op.f("ix_traffic_fine_plate"), "traffic_fine", ["plate"], unique=False)
    op.create_index(op.f("ix_traffic_fine_vehicle_id"), "traffic_fine", ["vehicle_id"], unique=False)
    op.create_index(op.f("ix_traffic_fine_driver_id"), "traffic_fine", ["driver_id"], unique=False)
    op.create_index(op.f("ix_traffic_fine_fine_date"), "traffic_fine", ["fine_date"], unique=False)

    # 5) Pneus
    op.create_table(
        "tire",
        sa.Column("code", sa.String(length=50), nullable=False),
        sa.Column("dot", sa.String(length=20), nullable=True),
        sa.Column("brand", sa.String(length=100), nullable=True),
        sa.Column("model", sa.String(length=100), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("retread_count", sa.Integer(), nullable=False),
        sa.Column("vehicle_id", sa.Uuid(), nullable=True),
        sa.Column("plate", sa.String(length=20), nullable=True),
        sa.Column("position", sa.String(length=30), nullable=True),
        sa.Column("observation", sa.String(), nullable=True),
        *_base44_columns(),
        sa.ForeignKeyConstraint(["vehicle_id"], ["vehicle.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_tire_legacy_id"), "tire", ["legacy_id"], unique=True)
    op.create_index(op.f("ix_tire_code"), "tire", ["code"], unique=True)
    op.create_index(op.f("ix_tire_dot"), "tire", ["dot"], unique=False)
    op.create_index(op.f("ix_tire_status"), "tire", ["status"], unique=False)
    op.create_index(op.f("ix_tire_vehicle_id"), "tire", ["vehicle_id"], unique=False)
    op.create_index(op.f("ix_tire_plate"), "tire", ["plate"], unique=False)

    op.create_table(
        "tire_movement",
        sa.Column("tire_id", sa.Uuid(), nullable=False),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("movement_type", sa.String(length=20), nullable=False),
        sa.Column("vehicle_id", sa.Uuid(), nullable=True),
        sa.Column("plate", sa.String(length=20), nullable=True),
        sa.Column("position", sa.String(length=30), nullable=True),
        sa.Column("km", sa.Integer(), nullable=True),
        sa.Column("reason", sa.String(length=255), nullable=True),
        sa.Column("service", sa.String(length=255), nullable=True),
        sa.Column("observation", sa.String(), nullable=True),
        *_base44_columns(),
        sa.ForeignKeyConstraint(["tire_id"], ["tire.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["vehicle_id"], ["vehicle.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_tire_movement_legacy_id"), "tire_movement", ["legacy_id"], unique=True)
    op.create_index(op.f("ix_tire_movement_tire_id"), "tire_movement", ["tire_id"], unique=False)
    op.create_index(op.f("ix_tire_movement_date"), "tire_movement", ["date"], unique=False)
    op.create_index(op.f("ix_tire_movement_vehicle_id"), "tire_movement", ["vehicle_id"], unique=False)


def downgrade() -> None:
    # Rollback: remove tudo que o upgrade criou. Os dados dessas tabelas/colunas se perdem.
    op.drop_table("tire_movement")
    op.drop_table("tire")
    op.drop_table("traffic_fine")
    op.drop_table("driver")

    op.drop_column("billing_record", "km_final")
    op.drop_column("billing_record", "km_inicial")
    op.drop_column("billing_record", "helper_name")
    op.drop_column("billing_record", "daily_expenses")

    op.drop_index(op.f("ix_vehicle_weight_class"), table_name="vehicle")
    op.drop_column("vehicle", "weight_class")
