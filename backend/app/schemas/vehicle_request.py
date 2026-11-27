from datetime import date, datetime, time
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.models.vehicle_request import PHOTO_KEYS
from app.schemas.common import Base44Read

RequestStatus = Literal["aguardando", "definido", "em_uso", "devolvido"]
LatLng = tuple[float, float]


class Route(BaseModel):
    """Trajeto desenhado no mapa. Limites evitam payloads abusivos."""

    o: LatLng
    p: list[LatLng] = Field(..., min_length=1, max_length=5)
    line: list[LatLng] | None = Field(None, max_length=5000)
    round_trip: bool = True


class VehicleRequestCreate(BaseModel):
    use_date: date
    start_time: time
    end_time: time
    destination: str = Field(..., min_length=1, max_length=255)
    purpose: str = Field(..., min_length=1, max_length=100)
    notes: str | None = Field(None, max_length=2000)
    estimated_km: float = Field(..., gt=0, le=100000)
    km_source: Literal["rota", "manual"] = "manual"
    route: Route | None = None


class AssignVehicle(BaseModel):
    vehicle_id: UUID


class Photos(BaseModel):
    """URLs das 4 fotos obrigatórias (chaves em PHOTO_KEYS)."""

    oleo: str = Field(..., min_length=1, max_length=500)
    motor: str = Field(..., min_length=1, max_length=500)
    arref: str = Field(..., min_length=1, max_length=500)
    km: str = Field(..., min_length=1, max_length=500)

    @field_validator("oleo", "motor", "arref", "km")
    @classmethod
    def _https_only(cls, v: str) -> str:
        # as URLs viram href/src no frontend: nada de javascript:, data: etc.
        if not v.startswith("https://"):
            raise ValueError("A URL da foto deve começar com https://")
        return v


assert set(Photos.model_fields) == set(PHOTO_KEYS)


class PickupIn(BaseModel):
    km: int = Field(..., ge=0)
    date: date
    time: time
    photos: Photos


class ReturnIn(PickupIn):
    pass


class AvailabilityBusy(BaseModel):
    vehicle_id: UUID
    start_time: time
    end_time: time


class Availability(BaseModel):
    date: date
    reservable: int
    busy: list[AvailabilityBusy]


class VehicleRequestListItem(Base44Read):
    requester_id: UUID
    requester_name: str
    use_date: date
    start_time: time
    end_time: time
    destination: str
    purpose: str
    notes: str | None = None
    estimated_km: float | None = None
    km_source: str | None = None
    status: RequestStatus
    vehicle_id: UUID | None = None
    plate: str | None = None
    vehicle_model: str | None = None
    pickup_at: datetime | None = None
    km_out: int | None = None
    return_at: datetime | None = None
    km_in: int | None = None
    has_route: bool = False
    photos_pickup: dict | None = None
    photos_return: dict | None = None

    @field_validator("estimated_km", mode="before")
    @classmethod
    def _num(cls, v):
        return None if v is None else float(v)


class VehicleRequestDetail(VehicleRequestListItem):
    route: dict | None = None
