from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import Date, ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, Base44Mixin

# Limite de recapagens: ao atingir, o pneu entra em alerta.
MAX_RETREADS = 3


class Tire(Base44Mixin, Base):
    __tablename__ = "tire"

    code: Mapped[str] = mapped_column(String(50), nullable=False, unique=True, index=True)
    dot: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    brand: Mapped[str | None] = mapped_column(String(100), nullable=True)
    model: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # estoque | em_uso | descartado (recapagem não é estado: o pneu volta ao estoque)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="estoque", index=True)
    retread_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Posição atual (preenchida só quando em_uso)
    vehicle_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("vehicle.id"), nullable=True, index=True
    )
    plate: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    position: Mapped[str | None] = mapped_column(String(30), nullable=True)
    observation: Mapped[str | None] = mapped_column(String, nullable=True)

    @property
    def max_retreads(self) -> int:
        return MAX_RETREADS

    @property
    def retread_alert(self) -> bool:
        return self.retread_count >= MAX_RETREADS


class TireMovement(Base44Mixin, Base):
    __tablename__ = "tire_movement"

    tire_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("tire.id", ondelete="CASCADE"), nullable=False, index=True
    )
    date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    # montagem | retirada | recapagem | troca_posicao
    movement_type: Mapped[str] = mapped_column(String(20), nullable=False)
    vehicle_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("vehicle.id"), nullable=True, index=True
    )
    plate: Mapped[str | None] = mapped_column(String(20), nullable=True)
    position: Mapped[str | None] = mapped_column(String(30), nullable=True)
    km: Mapped[int | None] = mapped_column(Integer, nullable=True)
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    service: Mapped[str | None] = mapped_column(String(255), nullable=True)
    observation: Mapped[str | None] = mapped_column(String, nullable=True)
