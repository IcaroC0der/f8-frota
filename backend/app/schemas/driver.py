from datetime import date

from pydantic import BaseModel, Field

from app.schemas.common import Base44Read


class DriverBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    cnh_number: str | None = Field(None, max_length=30)
    cnh_category: str | None = Field(None, max_length=5)
    cnh_expiry: date | None = None
    is_active: bool = True
    observation: str | None = None


class DriverCreate(DriverBase):
    pass


class DriverUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=255)
    cnh_number: str | None = Field(None, max_length=30)
    cnh_category: str | None = Field(None, max_length=5)
    cnh_expiry: date | None = None
    is_active: bool | None = None
    observation: str | None = None


class DriverResponse(DriverBase, Base44Read):
    pass
