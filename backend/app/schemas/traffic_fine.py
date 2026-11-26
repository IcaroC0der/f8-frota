from datetime import date
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import Base44Read


class TrafficFineBase(BaseModel):
    plate: str = Field(..., max_length=20)
    driver_id: UUID | None = None
    fine_date: date
    due_date: date
    amount: float = Field(..., ge=0)
    description: str | None = Field(None, max_length=255)
    paid: bool = False
    payment_date: date | None = None
    attachment_url: str | None = Field(None, max_length=500)
    observation: str | None = None


class TrafficFineCreate(TrafficFineBase):
    pass


class TrafficFineUpdate(BaseModel):
    plate: str | None = Field(None, max_length=20)
    driver_id: UUID | None = None
    fine_date: date | None = None
    due_date: date | None = None
    amount: float | None = Field(None, ge=0)
    description: str | None = Field(None, max_length=255)
    paid: bool | None = None
    payment_date: date | None = None
    attachment_url: str | None = Field(None, max_length=500)
    observation: str | None = None


class TrafficFineResponse(TrafficFineBase, Base44Read):
    vehicle_id: UUID | None = None
    driver_name: str | None = None
