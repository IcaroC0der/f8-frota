from __future__ import annotations

import uuid
from datetime import date
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Date, ForeignKey, Numeric, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, Base44Mixin

if TYPE_CHECKING:
    from app.models.vehicle import Vehicle


class VehicleDocument(Base44Mixin, Base):
    __tablename__ = "vehicle_document"

    plate: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    # FK opcional real
    vehicle_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("vehicle.id"), nullable=True, index=True
    )
    
    vehicle_model: Mapped[str | None] = mapped_column(String(255), nullable=True)
    category_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    
    doc_type: Mapped[str] = mapped_column(String(50), nullable=False)
    doc_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    due_date: Mapped[date] = mapped_column(Date, nullable=False)
    amount: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)
    
    paid: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    payment_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    
    agency: Mapped[str | None] = mapped_column(String(255), nullable=True)
    recurrence: Mapped[str | None] = mapped_column(String(50), nullable=True, default="Anual")
    attachment_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    observation: Mapped[str | None] = mapped_column(String, nullable=True)

    vehicle: Mapped["Vehicle"] = relationship("Vehicle", back_populates="documents")
