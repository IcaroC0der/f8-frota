from __future__ import annotations

import uuid
from datetime import date, datetime, time

from sqlalchemy import JSON, Date, DateTime, ForeignKey, Integer, Numeric, String, Time, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, Base44Mixin

# Fluxo: aguardando -> definido (gestor escolhe o carro) -> em_uso (retirada) -> devolvido
REQUEST_STATUSES = ("aguardando", "definido", "em_uso", "devolvido")
# Fotos obrigatórias na retirada e na devolução.
PHOTO_KEYS = ("oleo", "motor", "arref", "km")


class VehicleRequest(Base44Mixin, Base):
    """Solicitação de veículo (reserva) feita por um colaborador."""

    __tablename__ = "vehicle_request"

    requester_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("app_user.id"), nullable=False, index=True
    )
    requester_name: Mapped[str] = mapped_column(String(255), nullable=False)

    use_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    destination: Mapped[str] = mapped_column(String(255), nullable=False)
    purpose: Mapped[str] = mapped_column(String(100), nullable=False)
    notes: Mapped[str | None] = mapped_column(String, nullable=True)

    estimated_km: Mapped[float | None] = mapped_column(Numeric(10, 1), nullable=True)
    km_source: Mapped[str | None] = mapped_column(String(10), nullable=True)  # rota | manual
    # {"o": [lat, lng], "p": [[lat, lng], ...], "line": [[lat, lng], ...], "round_trip": bool}
    route: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    status: Mapped[str] = mapped_column(String(20), nullable=False, default="aguardando", index=True)
    vehicle_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("vehicle.id"), nullable=True, index=True
    )
    plate: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)

    # Horário local da frota (BRT), sem fuso.
    pickup_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    km_out: Mapped[int | None] = mapped_column(Integer, nullable=True)
    photos_pickup: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    return_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    km_in: Mapped[int | None] = mapped_column(Integer, nullable=True)
    photos_return: Mapped[dict | None] = mapped_column(JSON, nullable=True)
