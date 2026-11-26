from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import Base44Read

TireStatus = Literal["estoque", "em_uso", "descartado"]
MovementType = Literal["montagem", "retirada", "recapagem", "troca_posicao"]


class TireBase(BaseModel):
    code: str = Field(..., min_length=1, max_length=50)
    dot: str | None = Field(None, max_length=20)
    brand: str | None = Field(None, max_length=100)
    model: str | None = Field(None, max_length=100)
    retread_count: int = Field(0, ge=0)
    observation: str | None = None


class TireCreate(TireBase):
    """Pneu novo entra sempre no estoque; montagem é uma movimentação."""


class TireUpdate(BaseModel):
    code: str | None = Field(None, min_length=1, max_length=50)
    dot: str | None = Field(None, max_length=20)
    brand: str | None = Field(None, max_length=100)
    model: str | None = Field(None, max_length=100)
    retread_count: int | None = Field(None, ge=0)
    # Só descarte/reativação manual; em_uso é controlado pelas movimentações.
    status: Literal["estoque", "descartado"] | None = None
    observation: str | None = None


class TireResponse(TireBase, Base44Read):
    status: TireStatus
    vehicle_id: UUID | None = None
    plate: str | None = None
    position: str | None = None
    max_retreads: int
    retread_alert: bool


class TireMovementCreate(BaseModel):
    tire_id: UUID
    date: date
    movement_type: MovementType
    plate: str | None = Field(None, max_length=20)  # montagem
    position: str | None = Field(None, max_length=30)  # montagem / troca_posicao
    km: int | None = Field(None, ge=0)
    reason: str | None = Field(None, max_length=255)  # retirada
    service: str | None = Field(None, max_length=255)  # recapagem / trabalho feito
    observation: str | None = None


class TireMovementResponse(Base44Read):
    tire_id: UUID
    date: date
    movement_type: MovementType
    vehicle_id: UUID | None = None
    plate: str | None = None
    position: str | None = None
    km: int | None = None
    reason: str | None = None
    service: str | None = None
    observation: str | None = None
