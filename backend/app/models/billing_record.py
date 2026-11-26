from __future__ import annotations

import uuid
from datetime import date
from typing import TYPE_CHECKING

from sqlalchemy import Date, ForeignKey, Integer, Numeric, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, Base44Mixin

if TYPE_CHECKING:
    from app.models.vehicle import Vehicle


class BillingRecord(Base44Mixin, Base):
    __tablename__ = "billing_record"

    date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    plate: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    
    # FK opcional
    vehicle_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("vehicle.id"), nullable=True, index=True
    )
    
    vehicle_model: Mapped[str | None] = mapped_column(String(255), nullable=True)
    category_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    
    km_rodado: Mapped[float | None] = mapped_column(Numeric(10, 2), nullable=True)
    num_viagens: Mapped[int | None] = mapped_column(nullable=True)
    qt_entregue: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)
    valor_frete: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)
    valor_faturado: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    
    daily_expenses: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)
    helper_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    km_inicial: Mapped[int | None] = mapped_column(Integer, nullable=True)
    km_final: Mapped[int | None] = mapped_column(Integer, nullable=True)

    tipo_carga: Mapped[str | None] = mapped_column(String(100), nullable=True)
    motorista: Mapped[str | None] = mapped_column(String(255), nullable=True)
    cliente: Mapped[str | None] = mapped_column(String(255), nullable=True)
    tipo_operacao: Mapped[str | None] = mapped_column(String(100), nullable=True)
    nota_numero: Mapped[str | None] = mapped_column(String(50), nullable=True)
    observation: Mapped[str | None] = mapped_column(String, nullable=True)

    vehicle: Mapped["Vehicle"] = relationship("Vehicle", back_populates="billing_records")
