import uuid
from datetime import date
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class BillingRecordBase(BaseModel):
    date: date
    plate: str = Field(..., max_length=20)
    vehicle_model: Optional[str] = Field(None, max_length=255)
    category_name: Optional[str] = Field(None, max_length=120)
    km_rodado: Optional[float] = None
    num_viagens: Optional[int] = None
    qt_entregue: Optional[float] = None
    valor_frete: Optional[float] = None
    valor_faturado: float
    tipo_carga: Optional[str] = Field(None, max_length=100)
    motorista: Optional[str] = Field(None, max_length=255)
    cliente: Optional[str] = Field(None, max_length=255)
    tipo_operacao: Optional[str] = Field(None, max_length=100)
    nota_numero: Optional[str] = Field(None, max_length=50)
    observation: Optional[str] = None


class BillingRecordCreate(BillingRecordBase):
    pass


class BillingRecordUpdate(BillingRecordBase):
    date: Optional[date] = None
    plate: Optional[str] = Field(None, max_length=20)
    valor_faturado: Optional[float] = None


class BillingRecordResponse(BillingRecordBase):
    id: uuid.UUID
    legacy_id: Optional[str] = None
    vehicle_id: Optional[uuid.UUID] = None

    model_config = ConfigDict(from_attributes=True)
