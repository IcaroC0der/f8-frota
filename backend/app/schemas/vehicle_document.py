import uuid
from datetime import date
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class VehicleDocumentBase(BaseModel):
    plate: str = Field(..., max_length=20)
    vehicle_model: Optional[str] = Field(None, max_length=255)
    category_name: Optional[str] = Field(None, max_length=120)
    doc_type: str = Field(..., max_length=50)
    doc_name: Optional[str] = Field(None, max_length=255)
    due_date: date
    amount: Optional[float] = None
    paid: bool = False
    payment_date: Optional[date] = None
    agency: Optional[str] = Field(None, max_length=255)
    recurrence: Optional[str] = Field("Anual", max_length=50)
    attachment_url: Optional[str] = Field(None, max_length=500)
    observation: Optional[str] = None


class VehicleDocumentCreate(VehicleDocumentBase):
    pass


class VehicleDocumentUpdate(VehicleDocumentBase):
    plate: Optional[str] = Field(None, max_length=20)
    doc_type: Optional[str] = Field(None, max_length=50)
    due_date: Optional[date] = None


class VehicleDocumentResponse(VehicleDocumentBase):
    id: uuid.UUID
    legacy_id: Optional[str] = None
    vehicle_id: Optional[uuid.UUID] = None

    model_config = ConfigDict(from_attributes=True)
